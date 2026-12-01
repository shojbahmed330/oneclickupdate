import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import type { AppSpec } from "../_shared/nativeTypes.ts";
import { runRepairStep } from "./step.ts";
import type { Workspace } from "./tools/fs.ts";

Deno.test("repair applies mechanical fixes before calling the model", async () => {
  const workspace: Workspace = new Map([
    [
      "lib/core/errors.dart",
      "import 'package:drift/drift.dart';\n\nclass AppError {}\n",
    ],
  ]);
  let modelCalls = 0;
  const fetchImpl = (() => {
    modelCalls++;
    throw new Error("the model must not be called for a mechanical fix");
  }) as unknown as typeof fetch;

  const result = await runRepairStep({
    workspace,
    spec: { screens: [], dataModels: [] } as unknown as AppSpec,
    prompt: "",
    shellFiles: {},
    fetchImpl,
    step: 0,
    tokens: 0,
    cost: 0,
    errors: [{
      stage: "analyze",
      message: "error: undefined name 'Column' in lib/core/errors.dart",
      raw: "lib/core/errors.dart:1:1: error: undefined name 'Column'",
    }],
  });

  assertEquals(result.wrote, true);
  assertEquals(modelCalls, 0);
  assertEquals(
    workspace.get("lib/core/errors.dart")?.includes("package:drift/drift.dart"),
    false,
  );
});
