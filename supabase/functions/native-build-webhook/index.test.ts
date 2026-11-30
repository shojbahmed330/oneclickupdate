import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { planBuildTransition } from "../_shared/nativeBuildLogic.ts";

const base = { build_id: "build-1" };

Deno.test("step_done marks the step done and the build running", () => {
  const plan = planBuildTransition(
    { ...base, event: "step_done", step_key: "pub_get", detail: "ok" },
    { attempt: 1, maxAttempts: 10, buildStatus: "queued" },
  );

  assertEquals(plan.step, { key: "pub_get", status: "done", detail: "ok" });
  assertEquals(plan.buildStatus, "running");
  assertEquals(plan.runStatus, undefined);
});

Deno.test("build_failed on attempt 1 of 10 moves the run to repairing", () => {
  const plan = planBuildTransition(
    {
      ...base,
      event: "build_failed",
      step_key: "analyze",
      detail: "2 analyzer errors",
      error: { stage: "analyze", message: "2 analyzer errors", raw: "error • ..." },
    },
    { attempt: 1, maxAttempts: 10, buildStatus: "running" },
  );

  assertEquals(plan.buildStatus, "failed");
  assertEquals(plan.runStatus, "repairing");
  assertEquals(plan.error, [
    { stage: "analyze", message: "2 analyzer errors", raw: "error • ..." },
  ]);
});

Deno.test("build_failed on the last attempt fails the run", () => {
  const plan = planBuildTransition(
    { ...base, event: "build_failed", step_key: "build", detail: "gradle failed" },
    { attempt: 10, maxAttempts: 10, buildStatus: "running" },
  );

  assertEquals(plan.buildStatus, "failed");
  assertEquals(plan.runStatus, "failed");
});

Deno.test("build_done marks build and run ready with the apk url", () => {
  const plan = planBuildTransition(
    { ...base, event: "build_done", apk_url: "https://cdn/app.apk" },
    { attempt: 1, maxAttempts: 10, buildStatus: "running" },
  );

  assertEquals(plan.buildStatus, "ready");
  assertEquals(plan.runStatus, "ready");
  assertEquals(plan.apkUrl, "https://cdn/app.apk");
});

Deno.test("events after a final build state are ignored", () => {
  const plan = planBuildTransition(
    { ...base, event: "build_failed", detail: "late duplicate" },
    { attempt: 2, maxAttempts: 10, buildStatus: "ready" },
  );

  assertEquals(plan.duplicate, true);
  assertEquals(plan.buildStatus, undefined);
  assertEquals(plan.runStatus, undefined);
});

Deno.test("step_fail is treated as a build failure for the run", () => {
  const plan = planBuildTransition(
    { ...base, event: "step_fail", step_key: "analyze", detail: "broken" },
    { attempt: 3, maxAttempts: 10, buildStatus: "running" },
  );

  assertEquals(plan.step, { key: "analyze", status: "failed", detail: "broken" });
  assertEquals(plan.runStatus, "repairing");
});
