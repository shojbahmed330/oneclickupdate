// Repair factory: decides retry/fallback/stop, runs the repair agent with the
// stored build error, then dispatches the next build. Called from the build
// webhook through EdgeRuntime.waitUntil so GitHub gets a fast response.

import { decideRepair, type RepairDecision } from "./repairPolicy.ts";
import { readModelConfig } from "./models.ts";

const TEST_STAGES = ["pub_get", "codegen", "analyze", "test", "lint"];

export async function repairRun(admin: any, runId: string): Promise<RepairDecision> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const internalSecret = Deno.env.get("NATIVE_INTERNAL_SECRET");
  if (!internalSecret) throw new Error("NATIVE_INTERNAL_SECRET is not configured");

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
    await admin.from("native_runs")
      .update({ status: "failed", finished_at: new Date().toISOString() })
      .eq("id", runId);
    return decision;
  }

  const nextAttempt = Number(run.attempt ?? 1) + 1;
  await admin.from("native_runs")
    .update({
      status: "repairing",
      stage: "repair",
      attempt: nextAttempt,
      error: null,
    })
    .eq("id", runId);

  const { data: specRow } = await admin
    .from("app_specs")
    .select("spec")
    .eq("project_id", run.project_id)
    .maybeSingle();

  const headers = {
    "content-type": "application/json",
    "x-native-internal-secret": internalSecret,
  };

  const agentResponse = await fetch(`${supabaseUrl}/functions/v1/native-agent`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      projectId: run.project_id,
      userId: run.user_id,
      runId,
      mode: "repair",
      prompt: run.prompt,
      spec: specRow?.spec ?? null,
      errors: run.error ?? [],
    }),
  });

  if (!agentResponse.ok) {
    const detail = `repair agent failed (${agentResponse.status}): ${(await agentResponse.text()).slice(0, 300)}`;
    await admin.from("native_runs")
      .update({ status: "failed", error: [{ stage, message: detail }], finished_at: new Date().toISOString() })
      .eq("id", runId);
    return { action: "stop", reason: detail };
  }

  // Consume the SSE stream so the agent finishes its work in this request.
  await agentResponse.text();

  const { data: after } = await admin
    .from("native_runs")
    .select("status")
    .eq("id", runId)
    .maybeSingle();
  if (after?.status === "failed") {
    return { action: "stop", reason: "repair agent marked the run failed" };
  }

  const buildResponse = await fetch(`${supabaseUrl}/functions/v1/trigger-native-build`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      projectId: run.project_id,
      userId: run.user_id,
      runId,
      attempt: nextAttempt,
    }),
  });

  if (!buildResponse.ok) {
    const detail = `rebuild dispatch failed (${buildResponse.status}): ${(await buildResponse.text()).slice(0, 300)}`;
    await admin.from("native_runs")
      .update({ status: "failed", error: [{ stage, message: detail }], finished_at: new Date().toISOString() })
      .eq("id", runId);
    return { action: "stop", reason: detail };
  }

  return decision;
}
