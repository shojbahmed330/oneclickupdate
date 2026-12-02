// The native agent loop. One model call per step; tool calls mutate an
// in-memory workspace that is persisted to project_files after every batch.

import type { AppSpec } from "../_shared/nativeTypes.ts";
import { requireModelConfig } from "./models.ts";
import {
  chargeRun,
  loadProjectFiles,
  saveProjectFiles,
  seedBaseFiles,
  updateRun,
} from "./persist.ts";
import {
  buildFlutterSystemPrompt,
  buildGenerationUserPrompt,
  buildRepairUserPrompt,
} from "./prompts/flutter.ts";
import { executeTool, TOOL_DEFINITIONS, type ToolContext } from "./tools/index.ts";
import { saveCheckpoint } from "./tools/checkpoint.ts";
import { describeQaErrors, validateNativeProject } from "./qa.ts";
import { tryDirectGeneration } from "./direct.ts";
import type { CloudPromptContext } from "./supabaseCloud.ts";

export type AgentEvent = { type: string } & Record<string, unknown>;

export type RunNativeAgentInput = {
  admin: any;
  projectId: string;
  userId: string;
  runId: string;
  attempt: number;
  mode: "generate" | "repair";
  prompt: string;
  spec: AppSpec;
  errors?: unknown;
  maxSteps?: number;
  fetchImpl?: typeof fetch;
  cloud?: CloudPromptContext;
};

const MAX_STEPS = 28;
const TOOL_OUTPUT_LIMIT = 12000;
const SHELL_PATHS = [
  "lib/app/app.dart",
  "lib/app/router.dart",
  "lib/core/i18n.dart",
  "lib/core/storage/local_db.dart",
  "lib/features/home/home_screen.dart",
];

async function callModel(
  model: string,
  messages: Array<Record<string, unknown>>,
  fetchImpl: typeof fetch,
  tools: typeof TOOL_DEFINITIONS,
  toolChoice: "auto" | "required",
): Promise<{ message: any; usage: Record<string, unknown> }> {
  const apiKey = Deno.env.get("OPENROUTER_API_KEY");
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not configured");

  const response = await fetchImpl("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://oneclickupdate.vercel.app",
      "X-Title": "OneClick Native Agent",
    },
    body: JSON.stringify({
      model,
      messages,
      tools,
      tool_choice: toolChoice,
      temperature: 0.2,
      max_tokens: 8000,
      reasoning: { effort: "low" },
    }),
    signal: AbortSignal.timeout(120_000),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`OpenRouter ${response.status}: ${text.slice(0, 400)}`);
  }
  const data = await response.json();
  const message = data?.choices?.[0]?.message;
  if (!message) throw new Error("OpenRouter returned no message");
  return {
    message,
    usage: (data?.usage ?? {}) as Record<string, unknown>,
  };
}

export async function* runNativeAgent(
  input: RunNativeAgentInput,
): AsyncGenerator<AgentEvent> {
  const models = requireModelConfig();
  const fetchImpl = input.fetchImpl ?? fetch;

  const workspace = await loadProjectFiles(input.admin, input.projectId);
  if (input.mode === "generate" && workspace.size === 0) {
    seedBaseFiles(workspace);
    await saveProjectFiles(input.admin, input.projectId, input.userId, workspace);
    yield { type: "base-seeded", files: workspace.size };
  }
  if (workspace.size === 0) {
    throw new Error("Project workspace is empty; generate the app first.");
  }

  const checkpointId = await saveCheckpoint(
    input.admin,
    {
      runId: input.runId,
      projectId: input.projectId,
      userId: input.userId,
      attempt: input.attempt,
    },
    workspace,
  );
  yield { type: "checkpoint", checkpointId };

  const toolContext: ToolContext = {
    admin: input.admin,
    workspace,
    projectId: input.projectId,
    userId: input.userId,
    runId: input.runId,
    attempt: input.attempt,
  };

  const shellFiles = Object.fromEntries(
    SHELL_PATHS.map((path) => [path, workspace.get(path) ?? ""]),
  );
  const deadline = Date.now() + 10 * 60_000;

  // Preferred path: one JSON file plan. The tool loop below is the fallback.
  const direct = yield* tryDirectGeneration({
    workspace,
    mode: input.mode,
    prompt: input.prompt,
    spec: input.spec,
    errors: input.errors,
    shellFiles,
    fetchImpl,
    deadline,
    cloud: input.cloud,
  });
  if (direct.ok) {
    await saveProjectFiles(input.admin, input.projectId, input.userId, workspace);
    await updateRun(input.admin, input.runId, {
      ...(input.mode === "generate"
        ? { status: "generating", stage: "generated" }
        : { stage: "repair_done" }),
      tokens: direct.tokens,
      cost_estimate: Number(direct.cost.toFixed(6)),
    });
    await chargeRun(input.admin, input.userId);
    yield { type: "done", summary: direct.summary, files: workspace.size };
    return;
  }

  const messages: Array<Record<string, unknown>> = [
    {
      role: "system",
      content: buildFlutterSystemPrompt({
        mode: input.mode,
        spec: input.spec,
        files: [...workspace.keys()].sort(),
        shellFiles,
        errors: input.errors,
        cloud: input.cloud,
      }),
    },
    {
      role: "user",
      content: input.mode === "generate"
        ? buildGenerationUserPrompt(input.prompt)
        : buildRepairUserPrompt(input.errors),
    },
  ];

  const maxSteps = Math.min(input.maxSteps ?? MAX_STEPS, MAX_STEPS);
  let summary = "";
  let wroteFiles = false;
  let completed = false;
  let qaRounds = 0;
  let qaFailure = "";
  let totalTokens = 0;
  let totalCost = 0;
  let readCalls = 0;
  let stepsWithoutWrites = 0;
  let textNudges = 0;

  for (let step = 1; step <= maxSteps; step += 1) {
    if (Date.now() > deadline) {
      throw new Error("Generation timed out after 10 minutes");
    }
    yield { type: "step", step, maxSteps };
    let wroteThisStep = false;

    let result: { message: any; usage: Record<string, unknown> };
    const allowReads = readCalls < 2;
    const tools = wroteFiles
      ? TOOL_DEFINITIONS
      : TOOL_DEFINITIONS.filter((tool) =>
        allowReads || !["read_file", "list_dir", "done_native"].includes(tool.function.name)
      );
    const toolChoice: "auto" | "required" = !wroteFiles && step >= 2 ? "required" : "auto";

    try {
      result = await callModel(models.primary, messages, fetchImpl, tools, toolChoice);
    } catch (primaryError) {
      if (!models.fallback) throw primaryError;
      result = await callModel(models.fallback, messages, fetchImpl, tools, toolChoice);
    }

    totalTokens += Number(result.usage?.total_tokens ?? 0) || 0;
    const stepCost = Number(result.usage?.cost ?? 0);
    if (Number.isFinite(stepCost)) totalCost += stepCost;

    const message = result.message;

    const content = String(message?.content ?? "");
    const toolCalls = Array.isArray(message?.tool_calls) ? message.tool_calls : [];
    console.log(
      "native-agent step",
      step,
      "wrote",
      wroteFiles,
      "tools",
      toolCalls.map((call: any) => call?.function?.name).join(","),
      "content",
      content.slice(0, 160),
    );

    if (toolCalls.length === 0) {
      if (content) {
        summary = content;
        yield { type: "text-delta", delta: content };
      }
      if (wroteFiles) {
        completed = true;
        break;
      }
      if (textNudges >= 2) break;

      textNudges += 1;
      messages.push({ role: "assistant", content: content || "" });
      messages.push({
        role: "user",
        content:
          "Do not describe the plan or ask questions. Call write_file now to create " +
          "the feature files, update the router and i18n, then call done_native.",
      });
      continue;
    }

    messages.push({
      role: "assistant",
      content: content || null,
      tool_calls: toolCalls,
    });

    let finished = false;
    for (const call of toolCalls) {
      const name = String(call?.function?.name ?? "");
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(call?.function?.arguments || "{}");
      } catch {
        args = {};
      }

      yield {
        type: "tool-input",
        toolCallId: call?.id,
        toolName: name,
        input: args,
      };

      let output: Record<string, unknown>;
      if (name === "read_file" && readCalls >= 6) {
        output = {
          error:
            "Read budget exhausted. Stop reading and write the feature files now.",
        };
      } else {
        try {
          output = await executeTool(name, args, toolContext);
          if (["write_file", "edit_file", "multi_edit", "delete_file"].includes(name)) {
            wroteFiles = true;
            wroteThisStep = true;
          }
        } catch (error) {
          output = {
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }
      if (name === "read_file") readCalls += 1;

      yield {
        type: "tool-output",
        toolCallId: call?.id,
        toolName: name,
        output,
      };

      messages.push({
        role: "tool",
        tool_call_id: call?.id,
        content: JSON.stringify(output).slice(0, TOOL_OUTPUT_LIMIT),
      });

      if (output.done === true) {
        const qa = validateNativeProject(workspace);
        yield { type: "qa", ok: qa.ok, issues: qa.issues };
        summary = String(output.summary ?? "");

        if (qa.ok) {
          finished = true;
          completed = true;
        } else if (qaRounds < 1) {
          qaRounds += 1;
          messages.push({
            role: "user",
            content:
              `The QA gate rejected the project:\n${describeQaErrors(qa)}\n` +
              "Fix these errors, then call done_native again.",
          });
          finished = false;
        } else {
          qaFailure = describeQaErrors(qa);
          finished = true;
          completed = false;
        }
        break;
      }
    }

    await saveProjectFiles(input.admin, input.projectId, input.userId, workspace);
    yield { type: "files-saved", files: workspace.size };

    if (wroteThisStep) {
      stepsWithoutWrites = 0;
    } else {
      stepsWithoutWrites += 1;
      messages.push({
        role: "user",
        content:
          "You have not written any files yet. Do not call read_file again. " +
          "Write the feature files now, then call done_native when complete.",
      });
    }

    if (finished) break;
  }

  if (!completed) {
    throw new Error(
      qaFailure
        ? `QA gate failed:\n${qaFailure}`
        : "Agent stopped before done_native; nothing was finished.",
    );
  }

  await updateRun(
    input.admin,
    input.runId,
    {
      ...(input.mode === "generate"
        ? { status: "generating", stage: "generated" }
        : { stage: "repair_done" }),
      tokens: totalTokens,
      cost_estimate: Number(totalCost.toFixed(6)),
    },
  );
  await saveProjectFiles(input.admin, input.projectId, input.userId, workspace);
  await chargeRun(input.admin, input.userId);

  yield { type: "done", summary, files: workspace.size };
}
