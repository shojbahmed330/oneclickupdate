// Repair factory: decides retry/fallback/stop, runs the repair agent with the
// stored build error, then dispatches the next build. Called from the build
// webhook through EdgeRuntime.waitUntil so GitHub gets a fast response.

import { decideRepair, type RepairDecision } from "./repairPolicy.ts";
import { readModelConfig } from "./models.ts";
import { addChatMessage } from "./persist.ts";
import { normalizeBuildRepo } from "../_shared/nativeBuild.ts";

const TEST_STAGES = ["pub_get", "codegen", "analyze", "test", "lint"];

export async function repairRun(admin: any, runId: string): Promise<RepairDecision> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;

  const { data: run, error: runError } = await admin
    .from("native_runs")
    .select(
      "id, project_id, user_id, status, stage, attempt, max_attempts, prompt, error, started_at, created_at",
    )
    .eq("id", runId)
    .maybeSingle();
  if (runError || !run) throw new Error(`run not found: ${runError?.message ?? runId}`);
  if (run.status !== "repairing") {
    return { action: "stop", reason: `run is ${run.status}, not repairing` };
  }

  const { data: builds } = await admin
    .from("native_builds")
    .select("attempt, status")
    .eq("run_id", runId);
  const { data: events } = await admin
    .from("repair_events")
    .select("stage, action")
    .eq("run_id", runId);

  const stage = String(
    (Array.isArray(run.error) ? run.error[0]?.stage : null) ?? run.stage ?? "build",
  );
  const models = readModelConfig();

  const decision = decideRepair({
    stage,
    attempt: Number(run.attempt ?? 1),
    buildAttempts: builds?.length ?? 0,
    testAttempts: (events ?? []).filter((event: any) =>
      TEST_STAGES.includes(String(event.stage))
    ).length,
    runtimeAttempts: (events ?? []).filter((event: any) =>
      String(event.stage) === "runtime"
    ).length,
    startedAt: run.started_at ?? run.created_at ?? null,
    fallbackAvailable: Boolean(models.fallback),
    usedFallback: (events ?? []).some((event: any) => event.action === "fallback"),
  });

  await admin.from("repair_events").insert({
    run_id: runId,
    attempt: Number(run.attempt ?? 1),
    stage,
    error: run.error ?? null,
    action: decision.action,
    reason: decision.reason,
    model: decision.action === "fallback" ? models.fallback : models.primary,
  });

  if (decision.action === "stop") {
    const previous = Array.isArray(run.error) ? run.error : [];
    const last = previous.slice(-1)[0];
    const detail = last?.message
      ? `${decision.reason}. Last build error: ${String(last.message).slice(0, 800)}`
      : decision.reason;
    await admin.from("native_runs")
      .update({
        status: "failed",
        error: [...previous, { stage, message: detail }].slice(-50),
        finished_at: new Date().toISOString(),
      })
      .eq("id", runId);
    await addChatMessage(admin, {
      projectId: run.project_id,
      userId: run.user_id,
      role: "assistant",
      content: `The build could not be repaired automatically: ${detail}`,
      metadata: { runId },
    }).catch(() => {});
    return { ...decision, reason: detail };
  }

  const nextAttempt = Number(run.attempt ?? 1) + 1;
  await admin.from("native_runs")
    .update({
      status: "repairing",
      stage: "repair",
      attempt: nextAttempt,
      generation_step: 0,
    })
    .eq("id", runId);

  const pat = Deno.env.get("GITHUB_BUILD_PAT");
  const repo = normalizeBuildRepo(Deno.env.get("GITHUB_BUILD_REPO"));
  const workflow = Deno.env.get("GITHUB_NATIVE_GENERATE_WORKFLOW")?.trim() ||
    "native-generate.yml";
  const ref = Deno.env.get("GITHUB_BUILD_REF")?.trim() || "main";
  if (!pat || !repo) {
    const detail = "Repair worker is not configured (GITHUB_BUILD_PAT / GITHUB_BUILD_REPO)";
    await admin.from("native_runs")
      .update({ status: "failed", error: [{ stage, message: detail }], finished_at: new Date().toISOString() })
      .eq("id", runId);
    return { action: "stop", reason: detail };
  }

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
          run_id: runId,
          project_id: run.project_id,
          user_id: run.user_id,
          agent_url: `${supabaseUrl}/functions/v1/native-agent`,
          repair: "true",
          attempt: String(nextAttempt),
        },
      }),
    },
  );

  if (!dispatch.ok) {
    const detail = `repair worker dispatch failed (${dispatch.status}): ${
      (await dispatch.text()).slice(0, 300)
    }`;
    await admin.from("native_runs")
      .update({ status: "failed", error: [{ stage, message: detail }], finished_at: new Date().toISOString() })
      .eq("id", runId);
    return { action: "stop", reason: detail };
  }

  return decision;
}
