// Receives progress callbacks from build-flutter-apk.yml.
// Events: step_start | step_done | step_fail | build_done | build_failed.
// Idempotent: events for a build that is already ready/failed are ignored.

import { withSentry } from "../_shared/sentry.ts";
import {
  adminClient,
  hasValidBuildSecret,
  jsonResponse,
  NATIVE_CORS,
} from "../_shared/nativeBuild.ts";
import {
  type NativeBuildEvent,
  planBuildTransition,
} from "../_shared/nativeBuildLogic.ts";
import { repairRun } from "../native-agent/repair.ts";
import { addChatMessage } from "../native-agent/persist.ts";

/** First useful analyzer/build lines, so the chat shows the real failure. */
function buildErrorDetail(error: unknown): string {
  const first = Array.isArray(error) ? error[0] : null;
  if (!first) return "unknown error";
  const raw = String(first.raw ?? "");
  const lines = raw
    .split(/\r?\n/)
    .map((line: string) => line.trim())
    .filter((line: string) =>
      /error/i.test(line) && /\.dart|\.yaml|\.gradle/.test(line)
    )
    .slice(0, 3);
  const detail = lines.length > 0 ? lines.join(" | ") : String(first.message ?? "");
  return `${first.stage ?? "build"}: ${detail}`.slice(0, 900);
}

const EVENTS = new Set([
  "step_start",
  "step_done",
  "step_fail",
  "build_done",
  "build_failed",
]);

Deno.serve(withSentry("native-build-webhook", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: NATIVE_CORS });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!hasValidBuildSecret(req)) return jsonResponse({ error: "Forbidden" }, 403);

  let event: NativeBuildEvent;
  try {
    event = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  if (!event?.build_id || !event?.event) {
    return jsonResponse({ error: "build_id and event required" }, 400);
  }
  if (!EVENTS.has(event.event)) return jsonResponse({ error: "Unknown event" }, 400);

  const admin = adminClient();
  const now = new Date().toISOString();

  const { data: build, error: buildError } = await admin
    .from("native_builds")
    .select("id, run_id, project_id, user_id, attempt, status")
    .eq("id", event.build_id)
    .maybeSingle();
  if (buildError) {
    return jsonResponse({ error: "Could not load build", detail: buildError.message }, 500);
  }
  if (!build) return jsonResponse({ error: "Build not found" }, 404);

  let run: any = null;
  if (build.run_id) {
    const { data } = await admin
      .from("native_runs")
      .select("id, attempt, max_attempts, status")
      .eq("id", build.run_id)
      .maybeSingle();
    run = data;
  }

  const plan = planBuildTransition(event, {
    attempt: Number(run?.attempt ?? build.attempt ?? 1),
    maxAttempts: Number(run?.max_attempts ?? 10),
    buildStatus: String(build.status),
  });

  if (plan.duplicate) return jsonResponse({ ok: true, duplicate: true });

  if (plan.step) {
    const stepPatch: Record<string, unknown> = {
      status: plan.step.status,
      detail: plan.step.detail ?? null,
    };
    if (plan.step.status === "running") stepPatch.started_at = now;
    else stepPatch.finished_at = now;

    await admin.from("native_build_steps")
      .update(stepPatch)
      .eq("build_id", build.id)
      .eq("step_key", plan.step.key);
  }

  let finalApkUrl: string | null = plan.apkUrl ?? null;

  if (plan.buildStatus) {
    const buildPatch: Record<string, unknown> = { status: plan.buildStatus };
    if (plan.buildStatus === "running") buildPatch.started_at = now;
    if (plan.buildStatus === "ready") buildPatch.finished_at = now;
    if (plan.buildStatus === "failed") {
      buildPatch.finished_at = now;
      buildPatch.error = plan.error ?? null;
    }
    if (plan.apkUrl) {
      buildPatch.apk_url = plan.apkUrl;
      finalApkUrl = plan.apkUrl;
    }
    if (plan.aabUrl) buildPatch.aab_url = plan.aabUrl;

    if (plan.buildStatus === "ready" && event.apk_path) {
      const { data: signed } = await admin.storage
        .from("apk-builds")
        .createSignedUrl(event.apk_path, 60 * 60 * 24 * 7);
      if (signed?.signedUrl) {
        buildPatch.apk_url = signed.signedUrl;
        finalApkUrl = signed.signedUrl;
      }
    }

    await admin.from("native_builds").update(buildPatch).eq("id", build.id);
  }

  if (plan.runStatus && build.run_id) {
    const runPatch: Record<string, unknown> = {
      status: plan.runStatus,
      stage: plan.runStatus === "repairing" ? "repair" : "build",
    };
    if (plan.error) runPatch.error = plan.error;
    if (plan.runStatus === "ready" || plan.runStatus === "failed") {
      runPatch.finished_at = now;
    }
    if (plan.runStatus === "repairing") runPatch.finished_at = null;

    if (plan.runStatus === "ready") {
      const { data: runTiming } = await admin
        .from("native_runs")
        .select("started_at, created_at")
        .eq("id", build.run_id)
        .maybeSingle();
      const started = runTiming?.started_at ?? runTiming?.created_at;
      if (started) {
        const parsed = Date.parse(started);
        if (Number.isFinite(parsed)) {
          runPatch.time_to_apk_seconds = Math.max(
            0,
            Math.round((Date.now() - parsed) / 1000),
          );
        }
      }
      if (typeof event.apk_size_bytes === "number") {
        runPatch.apk_size_bytes = event.apk_size_bytes;
      }
    }

    await admin.from("native_runs").update(runPatch).eq("id", build.run_id);
  }

  if (plan.buildStatus === "failed" && !plan.duplicate) {
    await admin.from("native_build_steps")
      .update({ status: "failed", finished_at: now })
      .eq("build_id", build.id)
      .in("status", ["pending", "running"]);
  }

  // Kick off the bounded repair loop in the background so GitHub receives a
  // fast 200 and the next build/dispatch does not block this request.
  if (plan.runStatus === "repairing" && build.run_id) {
    await addChatMessage(admin, {
      projectId: build.project_id,
      userId: build.user_id,
      role: "assistant",
      content: "The build failed. The repair agent is fixing it and will rebuild automatically…",
      metadata: { runId: build.run_id, buildId: build.id },
    }).catch(() => {});
    const task = repairRun(admin, build.run_id)
      .then((decision) => console.log("repair decision", decision))
      .catch((error) => console.error("repair failed", error));
    const runtime = (globalThis as any).EdgeRuntime;
    if (runtime?.waitUntil) runtime.waitUntil(task);
  }

  if (plan.runStatus === "ready") {
    const apkUrl = finalApkUrl;
    if (build.run_id) {
      const now = new Date().toISOString();
      await admin.from("native_plan_steps").update({
        status: "done",
        detail: "APK uploaded",
        updated_at: now,
      }).eq("run_id", build.run_id).eq("step_key", "apk");
      await admin.from("native_plan_steps").update({
        status: "done",
        detail: "APK built",
        updated_at: now,
      }).eq("run_id", build.run_id).eq("step_key", "build");
    }
    await addChatMessage(admin, {
      projectId: build.project_id,
      userId: build.user_id,
      role: "assistant",
      content: apkUrl
        ? `Your APK is ready: ${apkUrl}`
        : "Your APK is ready.",
      metadata: { runId: build.run_id ?? undefined, buildId: build.id, apkUrl },
    }).catch(() => {});
  }

  if (plan.runStatus === "failed") {
    if (build.run_id) {
      await admin.from("native_plan_steps").update({
        status: "failed",
        detail: plan.error?.[0]?.message ?? "Build failed",
        updated_at: new Date().toISOString(),
      }).eq("run_id", build.run_id).eq("step_key", "apk");
    }
    await addChatMessage(admin, {
      projectId: build.project_id,
      userId: build.user_id,
      role: "assistant",
      content: `Native build failed: ${buildErrorDetail(plan.error)}`,
      metadata: { runId: build.run_id ?? undefined, buildId: build.id },
    }).catch(() => {});
  }

  return jsonResponse({ ok: true });
}));
