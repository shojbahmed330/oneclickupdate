import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import {
  DEFAULT_REPAIR_POLICY,
  decideRepair,
  type RepairInput,
} from "./repairPolicy.ts";

const now = Date.parse("2026-11-30T12:00:00Z");

function input(overrides: Partial<RepairInput> = {}): RepairInput {
  return {
    stage: "analyze",
    attempt: 1,
    buildAttempts: 1,
    testAttempts: 0,
    runtimeAttempts: 0,
    startedAt: "2026-11-30T11:50:00Z",
    fallbackAvailable: true,
    usedFallback: false,
    now,
    ...overrides,
  };
}

Deno.test("first analyzer failure retries with the repair agent", () => {
  const decision = decideRepair(input());
  assertEquals(decision.action, "retry");
});

Deno.test("second attempt uses the fallback model", () => {
  const decision = decideRepair(input({ attempt: 2, testAttempts: 1 }));
  assertEquals(decision.action, "fallback");
});

Deno.test("used fallback keeps retrying on the primary policy", () => {
  const decision = decideRepair(input({ attempt: 3, usedFallback: true }));
  assertEquals(decision.action, "retry");
});

Deno.test("five build attempts stop the run", () => {
  const decision = decideRepair(input({
    stage: "build",
    attempt: 5,
    buildAttempts: DEFAULT_REPAIR_POLICY.maxBuildAttempts,
  }));
  assertEquals(decision.action, "stop");
});

Deno.test("three test/lint attempts stop the run", () => {
  const decision = decideRepair(input({
    attempt: 4,
    testAttempts: DEFAULT_REPAIR_POLICY.maxTestAttempts,
  }));
  assertEquals(decision.action, "stop");
});

Deno.test("ten total attempts stop the run", () => {
  const decision = decideRepair(input({
    attempt: DEFAULT_REPAIR_POLICY.maxTotalAttempts,
  }));
  assertEquals(decision.action, "stop");
});

Deno.test("thirty minutes stop the run", () => {
  const decision = decideRepair(input({
    startedAt: "2026-11-30T11:20:00Z",
  }));
  assertEquals(decision.action, "stop");
});

Deno.test("three runtime attempts stop the run", () => {
  const decision = decideRepair(input({
    stage: "runtime",
    attempt: 4,
    runtimeAttempts: DEFAULT_REPAIR_POLICY.maxRuntimeAttempts,
  }));
  assertEquals(decision.action, "stop");
});
