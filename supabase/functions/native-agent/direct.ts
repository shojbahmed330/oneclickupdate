// Direct file generation for the native agent. DeepSeek's tool-calling loop
// proved unreliable (it kept replying with prose), so generation asks for one
// JSON object of complete files. The tool loop remains the fallback.

import type { AppSpec } from "../_shared/nativeTypes.ts";
import { requireModelConfig } from "./models.ts";
import { describeQaErrors, validateNativeProject } from "./qa.ts";
import {
  buildFlutterSystemPrompt,
  buildGenerationUserPrompt,
  buildRepairUserPrompt,
} from "./prompts/flutter.ts";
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
};

const JSON_RULE = `

Return ONLY one JSON object:
{"summary":"one line","files":{"relative/path":"complete file content"}}
No markdown, no prose. Include every file the app needs: the router, i18n,
local_db when tables changed, and every feature screen.
Create or change at least one file under lib/features/. Returning the base
shell unchanged is a failure.`;

async function callDirect(
  model: string,
  messages: Array<{ role: string; content: string }>,
  fetchImpl: typeof fetch,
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
      max_tokens: 12000,
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`OpenRouter ${response.status}: ${text.slice(0, 300)}`);
  }
  const data = await response.json();
  return {
    content: String(data?.choices?.[0]?.message?.content ?? ""),
    usage: (data?.usage ?? {}) as Record<string, unknown>,
  };
}

function parseFilePayload(content: string): {
  summary: string;
  files: Array<[string, string]>;
} {
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("model did not return JSON");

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
  if (files.length < 3) throw new Error("fewer than 3 files returned");

  return { summary: String(parsed?.summary ?? ""), files };
}

export async function* tryDirectGeneration(
  input: DirectInput,
): AsyncGenerator<DirectEvent, DirectResult> {
  const models = requireModelConfig();
  const messages: Array<{ role: string; content: string }> = [
    {
      role: "system",
      content:
        buildFlutterSystemPrompt({
          mode: input.mode,
          spec: input.spec,
          files: [...input.workspace.keys()].sort(),
          shellFiles: input.shellFiles,
          errors: input.errors,
        }) + JSON_RULE,
    },
    {
      role: "user",
      content: input.mode === "generate"
        ? `${buildGenerationUserPrompt(input.prompt)}\nReturn the complete app as JSON now.`
        : `${buildRepairUserPrompt(input.errors)}\nReturn the changed files as JSON.`,
    },
  ];

  let tokens = 0;
  let cost = 0;
  let lastError = "";

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    yield { type: "direct-attempt", attempt };
    try {
      const model = attempt === 1 ? models.primary : (models.fallback || models.primary);
      const response = await callDirect(model, messages, input.fetchImpl);

      tokens += Number(response.usage?.total_tokens ?? 0) || 0;
      const stepCost = Number(response.usage?.cost ?? 0);
      if (Number.isFinite(stepCost)) cost += stepCost;

      const payload = parseFilePayload(response.content);
      const pending: Array<[string, string]> = [];
      let changed = 0;
      let changedFeature = false;

      for (const [path, body] of payload.files) {
        assertWritablePath(path);
        const previous = input.workspace.get(path);
        if (previous !== body) {
          changed += 1;
          if (path.startsWith("lib/features/")) changedFeature = true;
        }
        pending.push([path, body]);
      }

      if (changed < 2) {
        throw new Error("returned the shell unchanged; implement the spec screens");
      }
      if (!changedFeature) {
        throw new Error("no feature screen was created or changed");
      }

      for (const [path, body] of pending) input.workspace.set(path, body);

      yield {
        type: "direct-files",
        files: pending.map(([path]) => path),
      };

      const qa = validateNativeProject(input.workspace);
      yield { type: "qa", ok: qa.ok, issues: qa.issues };
      if (qa.ok) {
        return { ok: true, summary: payload.summary, tokens, cost };
      }

      lastError = describeQaErrors(qa);
      messages.push({ role: "assistant", content: response.content.slice(0, 4000) });
      messages.push({
        role: "user",
        content: `The QA gate rejected those files:\n${lastError}\nReturn corrected complete files as JSON.`,
      });
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      messages.push({
        role: "user",
        content: `Your previous JSON was invalid: ${lastError}\nReturn the complete corrected JSON.`,
      });
    }
  }

  yield { type: "direct-failed", reason: lastError };
  return { ok: false, summary: "", tokens, cost };
}
