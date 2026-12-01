// Creates a native_builds row, seeds the step timeline and dispatches the
// build-flutter-apk.yml workflow on the build repo.
//
// POST { projectId, runId?, attempt? } -> { buildId }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { withSentry } from "../_shared/sentry.ts";
import {
  adminClient,
  fallbackPackageId,
  getBuildSecret,
  jsonResponse,
  NATIVE_BUILD_STEPS,
  NATIVE_CORS,
  normalizeBuildRepo,
} from "../_shared/nativeBuild.ts";

const PACKAGE_ID = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

Deno.serve(withSentry("trigger-native-build", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: NATIVE_CORS });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  try {
    const pat = Deno.env.get("GITHUB_BUILD_PAT");
    const repo = normalizeBuildRepo(Deno.env.get("GITHUB_BUILD_REPO"));
    const workflow = Deno.env.get("GITHUB_NATIVE_WORKFLOW")?.trim() || "build-flutter-apk.yml";
    const ref = Deno.env.get("GITHUB_BUILD_REF")?.trim() || "main";
    const webhookSecret = getBuildSecret();
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    if (!pat || !repo || !webhookSecret) {
      return jsonResponse({
        error:
          "Native build service not configured. Missing GITHUB_BUILD_PAT / GITHUB_BUILD_REPO / webhook secret.",
      }, 500);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });

    const body = await req.json().catch(() => ({}));
    const internalSecret = Deno.env.get("NATIVE_INTERNAL_SECRET");
    const isInternal = Boolean(
      internalSecret && req.headers.get("x-native-internal-secret") === internalSecret,
    );

    let userId: string;
    if (isInternal) {
      if (!body.userId) return jsonResponse({ error: "userId required" }, 400);
      userId = String(body.userId);
    } else {
      const { data: userData, error: userError } = await userClient.auth.getUser();
      if (userError || !userData.user) return jsonResponse({ error: "Unauthorized" }, 401);
      userId = userData.user.id;
    }

    const projectId: string | undefined = body.projectId;
    const runId: string | null = body.runId ?? null;
    if (!projectId) return jsonResponse({ error: "projectId required" }, 400);

    // v1 ships debug APKs only. The release signing path is intentionally
    // gated until KEYSTORE_ENCRYPTION_KEY and a keystore workflow are wired.
    const buildTarget = String(body.buildTarget ?? "apk-debug");
    if (buildTarget !== "apk-debug") {
      return jsonResponse({
        error: "release_signing_not_enabled",
        message: "Native v1 builds debug APKs only. Release signing is not enabled yet.",
      }, 400);
    }

    const admin = adminClient();

    const { data: project } = await admin
      .from("projects")
      .select("id, user_id, name")
      .eq("id", projectId)
      .maybeSingle();
    if (!project) return jsonResponse({ error: "Project not found" }, 404);
    if (project.user_id !== userId) return jsonResponse({ error: "Not your project" }, 403);

    let run: any = null;
    if (runId) {
      const { data } = await admin
        .from("native_runs")
        .select("id, user_id, project_id, status, attempt, max_attempts")
        .eq("id", runId)
        .maybeSingle();
      if (!data) return jsonResponse({ error: "Run not found" }, 404);
      if (data.user_id !== userId) return jsonResponse({ error: "Not your run" }, 403);
      if (data.status === "cancelled") {
        return jsonResponse({ error: "Run was cancelled" }, 409);
      }
      if (["spec", "generating", "building", "repairing"].includes(data.status)) {
        return jsonResponse({
          error: "not_ready",
          message: "The app is still being generated or built. Wait for it to finish.",
        }, 409);
      }
      run = data;
    }

    const { data: specRow } = await admin
      .from("app_specs")
      .select("spec")
      .eq("project_id", projectId)
      .maybeSingle();
    const spec = (specRow?.spec ?? {}) as Record<string, any>;

    const appName = String(spec.appName ?? project.name ?? "OneClick App").slice(0, 80);
    const packageId = PACKAGE_ID.test(String(spec.packageId ?? ""))
      ? String(spec.packageId)
      : fallbackPackageId(projectId);
    const versionName = String(spec.build?.versionName ?? "1.0.0");
    const versionCode = Math.max(1, Number(spec.build?.versionCode ?? 1));
    const attempt = Math.max(1, Number(body.attempt ?? run?.attempt ?? 1));

    const { data: build, error: buildError } = await admin
      .from("native_builds")
      .insert({
        run_id: runId,
        project_id: projectId,
        user_id: userId,
        attempt,
        status: "queued",
        target: buildTarget,
        started_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (buildError || !build) {
      return jsonResponse({ error: "Could not create build", detail: buildError?.message }, 500);
    }

    if (runId) {
      await admin
        .from("native_plan_steps")
        .update({
          status: "running",
          detail: "Build queued",
          updated_at: new Date().toISOString(),
        })
        .eq("run_id", runId)
        .eq("step_key", "build");
    }

    await admin.from("native_build_steps").insert(
      NATIVE_BUILD_STEPS.map((step) => ({
        build_id: build.id,
        step_key: step.key,
        label: step.label,
        step_order: step.order,
        status: step.key === "queued" ? "running" : "pending",
        started_at: step.key === "queued" ? new Date().toISOString() : null,
      })),
    );

    const callbackUrl = `${supabaseUrl}/functions/v1/native-build-webhook`;
    const filesUrl = `${supabaseUrl}/functions/v1/native-build-files?build_id=${build.id}`;

    const dispatch = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/${encodeURIComponent(workflow)}/dispatches`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${pat}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ref,
          inputs: {
            build_id: build.id,
            files_url: filesUrl,
            callback_url: callbackUrl,
            webhook_secret: webhookSecret,
            app_name: appName,
            package_id: packageId,
            version_name: versionName,
            version_code: String(versionCode),
            build_target: buildTarget,
          },
        }),
      },
    );

    if (!dispatch.ok) {
      const detail = `GitHub dispatch failed (${dispatch.status}): ${(await dispatch.text()).slice(0, 220)}`;
      const now = new Date().toISOString();
      await admin.from("native_builds")
        .update({ status: "failed", error: { stage: "upload", message: detail }, finished_at: now })
        .eq("id", build.id);
      if (runId) {
        await admin.from("native_runs")
          .update({ status: "failed", stage: "build", error: [{ stage: "build", message: detail }], finished_at: now })
          .eq("id", runId);
      }
      return jsonResponse({ error: "Failed to dispatch native workflow", detail }, 502);
    }

    if (runId) {
      await admin.from("native_runs")
        .update({ status: "building", stage: "build", started_at: new Date().toISOString() })
        .eq("id", runId);
    }

    return jsonResponse({ buildId: build.id, status: "queued" });
  } catch (error) {
    console.error("trigger-native-build error", error);
    return jsonResponse({
      error: "Internal error",
      detail: error instanceof Error ? error.message : String(error),
    }, 500);
  }
}));
