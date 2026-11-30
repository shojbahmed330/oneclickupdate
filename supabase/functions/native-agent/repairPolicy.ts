// Bounded repair policy: compile/build 5, test/lint 3, runtime 3, total 10
// attempts and 30 minutes. Pure logic so it can be tested without a build.

export type RepairPolicy = {
  maxBuildAttempts: number;
  maxTestAttempts: number;
  maxRuntimeAttempts: number;
  maxTotalAttempts: number;
  maxMinutes: number;
  maxTokens: number;
};

export const DEFAULT_REPAIR_POLICY: RepairPolicy = {
  maxBuildAttempts: 5,
  maxTestAttempts: 3,
  maxRuntimeAttempts: 3,
  maxTotalAttempts: 10,
  maxMinutes: 30,
  maxTokens: 120000,
};

export type RepairInput = {
  stage: string;
  attempt: number;
  buildAttempts: number;
  testAttempts: number;
  runtimeAttempts: number;
  startedAt: string | null;
  fallbackAvailable: boolean;
  usedFallback: boolean;
  now?: number;
};

export type RepairDecision = {
  action: "retry" | "fallback" | "stop";
  reason: string;
};

const TEST_STAGES = new Set(["pub_get", "codegen", "analyze", "test", "lint"]);

export function decideRepair(
  input: RepairInput,
  policy: RepairPolicy = DEFAULT_REPAIR_POLICY,
): RepairDecision {
  const now = input.now ?? Date.now();
  const started = input.startedAt ? Date.parse(input.startedAt) : Number.NaN;
  if (Number.isFinite(started) && now - started > policy.maxMinutes * 60_000) {
    return { action: "stop", reason: `time budget of ${policy.maxMinutes} minutes exhausted` };
  }

  if (input.attempt >= policy.maxTotalAttempts) {
    return {
      action: "stop",
      reason: `total attempt limit of ${policy.maxTotalAttempts} reached`,
    };
  }

  if (input.buildAttempts >= policy.maxBuildAttempts) {
    return {
      action: "stop",
      reason: `build attempt limit of ${policy.maxBuildAttempts} reached`,
    };
  }

  if (TEST_STAGES.has(input.stage) && input.testAttempts >= policy.maxTestAttempts) {
    return {
      action: "stop",
      reason: `test/lint attempt limit of ${policy.maxTestAttempts} reached`,
    };
  }

  if (input.stage === "runtime" && input.runtimeAttempts >= policy.maxRuntimeAttempts) {
    return {
      action: "stop",
      reason: `runtime attempt limit of ${policy.maxRuntimeAttempts} reached`,
    };
  }

  if (input.attempt >= 2 && input.fallbackAvailable && !input.usedFallback) {
    return { action: "fallback", reason: "switching to the fallback model" };
  }

  return { action: "retry", reason: "attempts remain" };
}
