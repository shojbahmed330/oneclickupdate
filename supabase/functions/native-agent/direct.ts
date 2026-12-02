// Direct file generation for the native agent. One small call per screen and
// one router call, so every request finishes inside the Edge background
// window. The tool loop remains the fallback.

import type { AppSpec } from "../_shared/nativeTypes.ts";
import { requireModelConfig } from "./models.ts";
import { describeQaErrors, validateNativeProject } from "./qa.ts";
import { buildFlutterSystemPrompt, buildRepairUserPrompt } from "./prompts/flutter.ts";
import type { CloudPromptContext } from "./supabaseCloud.ts";
import { assertWritablePath, type Workspace } from "./tools/fs.ts";

export type DirectEvent = { type: string } & Record<string, unknown>;

export type DirectResult = {
  ok: boolean;
  summary: string;
  tokens: number;
  cost: number;
};

type DirectInput = {
  workspace: Workspace;
  mode: "generate" | "repair";
  prompt: string;
  spec: AppSpec;
  errors?: unknown;
  shellFiles: Record<string, string>;
  fetchImpl: typeof fetch;
  deadline: number;
  cloud?: CloudPromptContext;
};

type WrittenScreen = {
  path: string;
  className: string;
  route: string;
  label: string;
};

const CALL_TIMEOUT_MS = 90_000;
const JSON_RULE = `

Return ONLY one JSON object:
{"summary":"one line","files":{"relative/path":"complete file content"}}
No markdown, no prose.`;

export function pascal(key: string): string {
  return key.split(/[-_]/).map((part) =>
    part.charAt(0).toUpperCase() + part.slice(1)
  ).join("");
}

export async function callDirect(
  model: string,
  messages: Array<{ role: string; content: string }>,
  fetchImpl: typeof fetch,
  maxTokens: number,
  format: "json" | "text" = "json",
): Promise<{ content: string; usage: Record<string, unknown> }> {
  const apiKey = Deno.env.get("OPENROUTER_API_KEY");
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not configured");

  const response = await fetchImpl("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://oneclickupdate.vercel.app",
      "X-Title": "OneClick Native Direct",
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.2,
      max_tokens: maxTokens,
      ...(format === "json" ? { response_format: { type: "json_object" } } : {}),
      reasoning: { effort: "low" },
    }),
    signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`OpenRouter ${response.status}: ${text.slice(0, 300)}`);
  }
  const data = await response.json();
  const content = String(data?.choices?.[0]?.message?.content ?? "");
  console.log(
    "direct content",
    content.length,
    "reasoning",
    data?.usage?.completion_tokens_details?.reasoning_tokens ?? 0,
  );
  return {
    content,
    usage: (data?.usage ?? {}) as Record<string, unknown>,
  };
}

export function parseFilePayload(content: string): {
  summary: string;
  files: Array<[string, string]>;
} {
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new Error(
      `model did not return JSON: ${content.slice(0, 240) || "<empty>"}`,
    );
  }

  const parsed = JSON.parse(content.slice(start, end + 1));
  const raw = parsed?.files;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("JSON.files must be an object of path -> content");
  }

  const files: Array<[string, string]> = [];
  for (const [path, body] of Object.entries(raw)) {
    assertWritablePath(path);
    if (typeof body !== "string") throw new Error(`${path} content must be a string`);
    if (body.length > 200000) throw new Error(`${path} is too large`);
    files.push([path, body]);
  }
  if (files.length === 0) throw new Error("no files returned");
  return { summary: String(parsed?.summary ?? ""), files };
}

function systemPrompt(input: DirectInput): string {
  return buildFlutterSystemPrompt({
    mode: input.mode,
    spec: input.spec,
    files: [...input.workspace.keys()].sort(),
    shellFiles: input.shellFiles,
    errors: input.errors,
    cloud: input.cloud,
  }) + JSON_RULE;
}

export async function* tryDirectGeneration(
  input: DirectInput,
): AsyncGenerator<DirectEvent, DirectResult> {
  const models = requireModelConfig();
  let tokens = 0;
  let cost = 0;
  let summary = "";
  const written: WrittenScreen[] = [];

  const addUsage = (usage: Record<string, unknown>) => {
    tokens += Number(usage?.total_tokens ?? 0) || 0;
    const stepCost = Number(usage?.cost ?? 0);
    if (Number.isFinite(stepCost)) cost += stepCost;
  };

  if (input.mode === "repair") {
    // Repair keeps the tool loop; small targeted fixes are handled below by QA.
    return { ok: false, summary: "", tokens, cost };
  }

  for (let index = 0; index < input.spec.screens.length; index += 1) {
    if (Date.now() > input.deadline) break;
    const screen = input.spec.screens[index];
    const isHome = index === 0;
    const slug = screen.key.replace(/-/g, "_");
    const path = isHome
      ? "lib/features/home/home_screen.dart"
      : `lib/features/${slug}/${slug}_screen.dart`;
    const className = isHome ? "HomeScreen" : `${pascal(screen.key)}Screen`;

    yield { type: "direct-attempt", phase: screen.key, attempt: 1 };
    try {
      const response = await callDirect(
        models.primary,
        [
          { role: "system", content: systemPrompt(input) },
          {
            role: "user",
            content:
              `Write ONLY the file ${path}. Define class ${className} ` +
              `(StatelessWidget or ConsumerWidget). It must compile.\n` +
              `Screen: ${screen.label} — ${screen.purpose}. Route: ${screen.route}.\n` +
              "Use AppScaffold from ../../core/widgets/app_scaffold.dart, Material 3, " +
              "SafeArea/scrollable bodies. Do not use AppLocalizations keys; write the " +
              "visible text directly from the spec. Use go_router for navigation if needed.\n" +
              `Return {"files":{"${path}":"<complete Dart>"}}.`,
          },
        ],
        input.fetchImpl,
        2600,
      );
      addUsage(response.usage);
      const payload = parseFilePayload(response.content);
      if (payload.summary) summary = payload.summary;

      const entry = payload.files.find(([filePath]) => filePath.endsWith(".dart"));
      if (!entry) throw new Error("no Dart file returned");
      const [filePath, body] = entry;
      if (input.workspace.get(filePath) === body) throw new Error("file unchanged");
      input.workspace.set(filePath, body);
      written.push({ path: filePath, className, route: screen.route, label: screen.label });
      yield { type: "direct-files", phase: screen.key, files: [filePath] };
    } catch (error) {
      yield {
        type: "direct-failed",
        phase: screen.key,
        reason: error instanceof Error ? error.message : String(error),
      };
    }
  }

  if (written.length === 0) return { ok: false, summary, tokens, cost };

  // One router call that imports only the screens actually written.
  if (Date.now() < input.deadline) {
    yield { type: "direct-attempt", phase: "router", attempt: 1 };
  try {
    const routes = written.map((screen) => {
      const importPath = screen.path
        .replace(/^lib\//, "../")
        .replace(/\.dart$/, ".dart");
      return `- ${screen.route} -> ${screen.className} from "${importPath}" (${screen.label})`;
    }).join("\n");

    const response = await callDirect(
      models.primary,
      [
        { role: "system", content: systemPrompt(input) },
        {
          role: "user",
          content:
            "Rewrite lib/app/router.dart only. Keep the same appRouterProvider shape. " +
            "Import flutter_riverpod and go_router. Routes:\n" + routes +
            "\nReturn {\"files\":{\"lib/app/router.dart\":\"<complete Dart>\"}}.",
        },
      ],
      input.fetchImpl,
      2200,
    );
    addUsage(response.usage);
    const payload = parseFilePayload(response.content);
    const router = payload.files.find(([path]) => path === "lib/app/router.dart");
    if (router) input.workspace.set("lib/app/router.dart", router[1]);
    yield { type: "direct-files", phase: "router", files: ["lib/app/router.dart"] };
  } catch (error) {
    yield {
      type: "direct-failed",
      phase: "router",
      reason: error instanceof Error ? error.message : String(error),
    };
  }
  }

  const qa = validateNativeProject(input.workspace);
  yield { type: "qa", ok: qa.ok, issues: qa.issues };
  if (qa.ok) return { ok: true, summary, tokens, cost };

  try {
    const response = await callDirect(
      models.fallback || models.primary,
      [
        { role: "system", content: systemPrompt(input) },
        {
          role: "user",
          content: `The QA gate rejected the project:\n${describeQaErrors(qa)}\n` +
            "Return only the files that fix these errors as JSON.",
        },
      ],
      input.fetchImpl,
      3000,
    );
    addUsage(response.usage);
    const payload = parseFilePayload(response.content);
    for (const [path, body] of payload.files) input.workspace.set(path, body);
  } catch (error) {
    yield {
      type: "direct-failed",
      phase: "qa",
      reason: error instanceof Error ? error.message : String(error),
    };
  }

  const finalQa = validateNativeProject(input.workspace);
  yield { type: "qa", ok: finalQa.ok, issues: finalQa.issues };
  return { ok: finalQa.ok, summary, tokens, cost };
}
