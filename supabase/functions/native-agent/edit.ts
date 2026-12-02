// Incremental edits for native projects. Simple changes (a theme colour or the
// app name) are deterministic. Anything else goes through a planner that sees
// the spec, a file index and only the target files — never the whole project.

import { parseColor } from "./colors.ts";
import { callDirect } from "./direct.ts";
import { createPlanSteps, editPlan } from "./plan.ts";
import { requireModelConfig } from "./models.ts";
import { buildFlutterSystemPrompt } from "./prompts/flutter.ts";
import { describeQaErrors, validateNativeProject } from "./qa.ts";
import {
  addChatMessage,
  createNativeRun,
  saveAppSpec,
  saveProjectFiles,
  updateRun,
} from "./persist.ts";
import { assertWritablePath, type Workspace } from "./tools/fs.ts";
import type { CloudPromptContext } from "./supabaseCloud.ts";

export class EditUnsupported extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EditUnsupported";
  }
}

export type EditInput = {
  projectId: string;
  userId: string;
  prompt: string;
  spec: Record<string, unknown>;
  workspace: Workspace;
  fetchImpl: typeof fetch;
  cloud?: CloudPromptContext;
};

export type EditResult = {
  runId: string;
  summary: string;
  changedFiles: string[];
  seedColor?: string;
};

const THEME_PATH = "lib/app/theme.dart";
const SHELL_PATHS = [
  "lib/app/app.dart",
  "lib/app/router.dart",
  "lib/core/i18n.dart",
  "lib/core/storage/local_db.dart",
  "lib/core/widgets/app_scaffold.dart",
  "lib/features/home/home_screen.dart",
];

const PLANNER_RULES = `You are the change planner for an existing Flutter app.
Return ONLY one JSON object:
{"summary":"one line","files":[{"path":"lib/...dart","instruction":"the exact change"}]}

Rules:
- Choose 1 to 2 EXISTING files from the file list. Never invent a path.
- Do not add a screen, a dependency, a package or an asset.
- Do not change the theme colour; that is handled separately.
- Keep the change small. The instruction must say what to change and where.
- If the request cannot be done by editing existing files, return
  {"summary":"why it needs a new screen or feature","files":[]}.`;

function cleanDart(content: string): string {
  let value = content.trim();
  if (value.startsWith("```")) {
    value = value.replace(/^```(?:dart)?\s*\n?/i, "").replace(/```\s*$/, "").trim();
  }
  return value;
}

export function parseAppName(prompt: string): string | null {
  const patterns = [
    /(?:app|application)\s+(?:name|title)\s+(?:is|to|should be|will be)\s+["']?([^"'\n.]{2,60})/i,
    /rename\s+(?:the\s+)?app\s+(?:to|as)\s+["']?([^"'\n.]{2,60})/i,
    /(?:change|set)\s+(?:the\s+)?(?:app|application)\s+name\s+(?:to|as)\s+["']?([^"'\n.]{2,60})/i,
  ];
  for (const pattern of patterns) {
    const match = prompt.match(pattern);
    if (match) return match[1].trim().replace(/[",.;]+$/, "");
  }
  return null;
}

function parsePlanner(content: string): { summary: string; files: Array<{ path: string; instruction: string }> } {
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new EditUnsupported("The change planner did not return a plan.");
  }
  let parsed: any;
  try {
    parsed = JSON.parse(content.slice(start, end + 1));
  } catch {
    throw new EditUnsupported("The change planner returned invalid JSON.");
  }
  const files = Array.isArray(parsed?.files) ? parsed.files : [];
  const list = files
    .filter((item: any) => typeof item?.path === "string" && typeof item?.instruction === "string")
    .slice(0, 2)
    .map((item: any) => ({ path: item.path, instruction: item.instruction }));
  return { summary: String(parsed?.summary ?? "Change requested"), files: list };
}

async function finishEdit(
  admin: any,
  input: EditInput,
  spec: Record<string, unknown>,
  summary: string,
  changedFiles: string[],
  seedColor?: string,
  tokens = 0,
  cost = 0,
): Promise<EditResult> {
  const specId = await saveAppSpec(
    admin,
    input.projectId,
    input.userId,
    spec,
    String(spec.language ?? "en"),
  );
  await saveProjectFiles(admin, input.projectId, input.userId, input.workspace);

  const runId = await createNativeRun(admin, {
    projectId: input.projectId,
    userId: input.userId,
    prompt: input.prompt,
    model: "incremental-edit",
    specId,
    stage: "edit",
  });
  await updateRun(admin, runId, {
    status: "code_ready",
    stage: "code_ready",
    spec_id: specId,
    tokens,
    cost_estimate: Number(cost.toFixed(6)),
  });
  await createPlanSteps(admin, input.projectId, runId, editPlan(summary));

  await addChatMessage(admin, {
    projectId: input.projectId,
    userId: input.userId,
    role: "user",
    content: input.prompt,
    metadata: { runId, edit: "incremental" },
  });
  await addChatMessage(admin, {
    projectId: input.projectId,
    userId: input.userId,
    role: "assistant",
    content:
      `${summary}. Changed: ${changedFiles.join(", ")}. ` +
      "Review the app, then press Build APK when you want a new APK.",
    metadata: { runId, edit: "incremental", changedFiles, seedColor },
  });

  return { runId, summary, changedFiles, seedColor };
}

async function applyThemeEdit(
  admin: any,
  input: EditInput,
  seedColor: string,
): Promise<EditResult> {
  const theme = input.workspace.get(THEME_PATH);
  if (!theme) {
    throw new EditUnsupported("This project has no theme.dart yet; finish the first generation first.");
  }
  const argb = `0xFF${seedColor.slice(1).toUpperCase()}`;
  const nextTheme = theme.replace(
    /kSeedColor\s*=\s*Color\(0x[0-9A-Fa-f]{8}\)/,
    `kSeedColor = Color(${argb})`,
  );
  if (nextTheme === theme) {
    throw new EditUnsupported("Could not find the seed colour in theme.dart.");
  }
  input.workspace.set(THEME_PATH, nextTheme);

  const spec: Record<string, unknown> = {
    ...input.spec,
    theme: {
      ...((input.spec.theme ?? {}) as Record<string, unknown>),
      seedColor,
    },
  };
  return finishEdit(admin, input, spec, `Theme colour ${seedColor}`, [THEME_PATH], seedColor);
}

async function applyAppNameEdit(
  admin: any,
  input: EditInput,
  appName: string,
): Promise<EditResult> {
  const spec: Record<string, unknown> = { ...input.spec, appName };
  const changed: string[] = [];

  const i18n = input.workspace.get("lib/core/i18n.dart");
  if (i18n) {
    const escaped = appName.replace(/'/g, "\\'");
    const next = i18n.replace(
      /('app\.title'\s*:\s*)'[^']*'/g,
      `$1'${escaped}'`,
    );
    if (next !== i18n) {
      input.workspace.set("lib/core/i18n.dart", next);
      changed.push("lib/core/i18n.dart");
    }
  }

  return finishEdit(admin, input, spec, `App name changed to ${appName}`, changed);
}

async function applyGeneralEdit(admin: any, input: EditInput): Promise<EditResult> {
  const models = requireModelConfig();
  let tokens = 0;
  let cost = 0;
  const addUsage = (usage?: Record<string, unknown>) => {
    tokens += Number(usage?.total_tokens ?? 0) || 0;
    const stepCost = Number(usage?.cost ?? 0);
    if (Number.isFinite(stepCost)) cost += stepCost;
  };
  const files = [...input.workspace.keys()]
    .filter((path) => path.startsWith("lib/") && path.endsWith(".dart"))
    .sort();
  if (files.length === 0) throw new EditUnsupported("This project has no Dart files yet.");

  const planResponse = await callDirect(
    models.primary,
    [
      { role: "system", content: PLANNER_RULES },
      {
        role: "user",
        content:
          `App spec:\n${JSON.stringify(input.spec).slice(0, 14000)}\n\n` +
          `Existing files:\n${files.join("\n")}\n\n` +
          `Requested change:\n${input.prompt}`,
      },
    ],
    input.fetchImpl,
    2500,
    "json",
  );
  const plan = parsePlanner(planResponse.content);
  addUsage(planResponse.usage);
  if (plan.files.length === 0) {
    throw new EditUnsupported(plan.summary || "This change needs a new screen, which is not supported yet.");
  }

  const shellFiles = Object.fromEntries(
    SHELL_PATHS.map((path) => [path, input.workspace.get(path) ?? ""]),
  );
  const changed: string[] = [];

  for (const file of plan.files) {
    assertWritablePath(file.path);
    const current = input.workspace.get(file.path);
    if (current === undefined) {
      throw new EditUnsupported(`The planner chose a file that does not exist: ${file.path}`);
    }

    const system = buildFlutterSystemPrompt({
      mode: "generate",
      spec: input.spec as any,
      files,
      shellFiles,
      cloud: input.cloud,
    }) + `\n\nIncremental change rules:
- Rewrite ONLY ${file.path}. Keep every other file unchanged.
- Preserve existing behaviour and navigation unless the request says otherwise.
- Return the complete raw Dart file, no markdown, no JSON, no explanation.`;

    let next = "";
    for (const model of [models.primary, models.fallback]) {
      if (!model) continue;
      for (let attempt = 0; attempt < 1; attempt++) {
        const response = await callDirect(
          model,
          [
            { role: "system", content: system },
            {
              role: "user",
              content:
                `Target file: ${file.path}\n\nCurrent content:\n${current.slice(0, 18000)}\n\n` +
                `Change: ${file.instruction}\n\n` +
                "Return the complete raw Dart file now.",
            },
          ],
          input.fetchImpl,
          8000,
          "text",
        );
        const dart = cleanDart(response.content);
        addUsage(response.usage);
        if (dart.includes("class ") || /\b(import|library|part)\s+['"]/.test(dart)) {
          next = dart;
          break;
        }
      }
      if (next) break;
    }
    if (!next) {
      throw new EditUnsupported(`The code change for ${file.path} did not return valid Dart.`);
    }
    input.workspace.set(file.path, next);
    changed.push(file.path);
  }

  const qa = validateNativeProject(input.workspace);
  if (!qa.ok) {
    throw new EditUnsupported(`The change failed QA: ${describeQaErrors(qa)}`);
  }

  return finishEdit(
    admin,
    input,
    input.spec,
    `Change applied: ${plan.summary}`,
    changed,
    undefined,
    tokens,
    cost,
  );
}

/** One entry point for every follow-up command. */
export async function applyEdit(admin: any, input: EditInput): Promise<EditResult> {
  const seedColor = parseColor(input.prompt);
  if (seedColor) return applyThemeEdit(admin, input, seedColor);

  const appName = parseAppName(input.prompt);
  if (appName) return applyAppNameEdit(admin, input, appName);

  return applyGeneralEdit(admin, input);
}
