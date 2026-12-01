// Persistent checklist for native runs. The step endpoint updates one row per
// completed task; the Studio renders this instead of guessing progress.

export type PlanStepStatus = "pending" | "running" | "done" | "failed" | "skipped";

export type PlanStepInput = {
  key: string;
  label: string;
  status: PlanStepStatus;
  detail?: string | null;
  order: number;
};

export function generationPlan(spec: any): PlanStepInput[] {
  const screens = Array.isArray(spec?.screens) ? spec.screens : [];
  const steps: PlanStepInput[] = [
    {
      key: "spec",
      label: "Requirements and spec",
      status: "done",
      detail: `${screens.length} screens`,
      order: 0,
    },
  ];
  let order = 1;

  if (Array.isArray(spec?.dataModels) && spec.dataModels.length > 0) {
    steps.push({ key: "database", label: "Database schema", status: "pending", order: order++ });
  }
  for (const screen of screens) {
    const key = String(screen?.key ?? "screen");
    steps.push({
      key: `screen:${key}`,
      label: `Screen: ${String(screen?.label ?? key)}`,
      status: "pending",
      order: order++,
    });
  }
  steps.push({ key: "router", label: "Navigation and router", status: "pending", order: order++ });
  steps.push({ key: "qa", label: "Quality checks (analyze/tests)", status: "pending", order: order++ });
  steps.push({
    key: "build",
    label: "Build APK (waiting for your approval)",
    status: "pending",
    order: order++,
  });
  steps.push({ key: "apk", label: "APK artifact", status: "pending", order: order++ });
  return steps;
}

export function editPlan(summary: string): PlanStepInput[] {
  return [
    { key: "change", label: "Change applied", status: "done", detail: summary, order: 0 },
    {
      key: "build",
      label: "Build APK (waiting for your approval)",
      status: "pending",
      order: 1,
    },
    { key: "apk", label: "APK artifact", status: "pending", order: 2 },
  ];
}

/** Which plan row a generation step number belongs to. */
export function planKeyForStep(spec: any, step: number): string | null {
  const screens = Array.isArray(spec?.screens) ? spec.screens : [];
  const hasModels = Array.isArray(spec?.dataModels) && spec.dataModels.length > 0;
  if (step === 0) return hasModels ? "database" : null;
  if (step >= 1 && step <= screens.length) {
    const key = screens[step - 1]?.key;
    return key ? `screen:${key}` : null;
  }
  if (step === screens.length + 1) return "router";
  if (step === screens.length + 2) return "qa";
  if (step === screens.length + 3) return "qa";
  if (step === screens.length + 4) return "qa";
  return null;
}

export async function createPlanSteps(
  admin: any,
  projectId: string,
  runId: string,
  steps: PlanStepInput[],
): Promise<void> {
  await admin.from("native_plan_steps").delete().eq("run_id", runId);
  if (steps.length === 0) return;
  const rows = steps.map((step) => ({
    project_id: projectId,
    run_id: runId,
    step_key: step.key,
    label: step.label,
    status: step.status,
    detail: step.detail ?? null,
    step_order: step.order,
  }));
  const { error } = await admin.from("native_plan_steps").insert(rows);
  if (error) console.warn("plan steps insert skipped:", error.message);
}

export async function updatePlanStep(
  admin: any,
  runId: string,
  key: string,
  patch: { status?: PlanStepStatus; detail?: string | null },
): Promise<void> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.status) row.status = patch.status;
  if (patch.detail !== undefined) row.detail = patch.detail;
  await admin
    .from("native_plan_steps")
    .update(row)
    .eq("run_id", runId)
    .eq("step_key", key);
}
