// One model step per HTTP request. A GitHub Actions worker calls this until
// the app (shell screens, router, QA fix) is complete, so no single Edge
// request needs to outlive the 150s limit.

import type { AppSpec } from "../_shared/nativeTypes.ts";
import { requireModelConfig } from "./models.ts";
import { describeQaErrors, validateNativeProject } from "./qa.ts";
import { buildFlutterSystemPrompt } from "./prompts/flutter.ts";
import { assertWritablePath, type Workspace } from "./tools/fs.ts";
import { callDirect, parseFilePayload, pascal } from "./direct.ts";

export type StepInput = {
  workspace: Workspace;
  spec: AppSpec;
  prompt: string;
  shellFiles: Record<string, string>;
  fetchImpl: typeof fetch;
  step: number;
  tokens: number;
  cost: number;
};

export type StepResult = {
  done: boolean;
  nextStep: number;
  wrote: boolean;
  tokens: number;
  cost: number;
  error?: string;
  fatal?: boolean;
  summary?: string;
};

const JSON_RULE = `

Return ONLY one JSON object:
{"summary":"one line","files":{"relative/path":"complete file content"}}
No markdown, no prose.`;

const DART_RULE = `

Return ONLY the complete Dart source file. No markdown fences, no JSON,
no explanation. Keep the file under 140 lines and keep it compiling.`;

function system(input: StepInput, format: "json" | "text" = "json"): string {
  return buildFlutterSystemPrompt({
    mode: "generate",
    spec: input.spec,
    files: [...input.workspace.keys()].sort(),
    shellFiles: input.shellFiles,
  }) + (format === "text" ? DART_RULE : JSON_RULE);
}

function cleanDart(content: string): string {
  let value = content.trim();
  if (value.startsWith("```")) {
    value = value.replace(/^```(?:dart)?\s*\n?/i, "").replace(/```\s*$/, "").trim();
  }
  return value;
}

function screenTarget(spec: AppSpec, index: number) {
  const screen = spec.screens[index];
  const isHome = index === 0;
  const slug = screen.key.replace(/-/g, "_");
  return {
    screen,
    path: isHome
      ? "lib/features/home/home_screen.dart"
      : `lib/features/${slug}/${slug}_screen.dart`,
    className: isHome ? "HomeScreen" : `${pascal(screen.key)}Screen`,
  };
}

export async function runDirectStep(input: StepInput): Promise<StepResult> {
  const models = requireModelConfig();
  const screens = input.spec.screens;
  const total = screens.length;
  const routerStep = total;
  const qaStep = total + 1;
  const fixStep = total + 2;
  const finalQaStep = total + 3;

  let tokens = input.tokens;
  let cost = input.cost;

  const addUsage = (usage: Record<string, unknown>) => {
    tokens += Number(usage?.total_tokens ?? 0) || 0;
    const stepCost = Number(usage?.cost ?? 0);
    if (Number.isFinite(stepCost)) cost += stepCost;
  };

  if (input.step < total) {
    const target = screenTarget(input.spec, input.step);
    try {
      const response = await callDirect(
        models.primary,
        [
          { role: "system", content: system(input, "text") },
          {
            role: "user",
            content:
              `Write ONLY the complete Dart file for ${target.path}. ` +
              `Define class ${target.className} (StatelessWidget or ConsumerWidget).\n` +
              `Screen: ${target.screen.label} — ${target.screen.purpose}. ` +
              `Route: ${target.screen.route}.\n` +
              "Use AppScaffold from ../../core/widgets/app_scaffold.dart, Material 3, " +
              "SafeArea/scrollable bodies. Do not use AppLocalizations keys; write the " +
              "visible text directly from the spec. Use go_router for navigation if needed. " +
              "Keep it under 140 lines.\n" +
              "Return the raw Dart source only, no markdown.",
          },
        ],
        input.fetchImpl,
        8000,
        "text",
      );
      addUsage(response.usage);
      const dart = cleanDart(response.content);
      if (dart.startsWith("{")) {
        const payload = parseFilePayload(dart);
        const entry = payload.files.find(([path]) => path.endsWith(".dart"));
        if (!entry) throw new Error("no Dart file returned");
        assertWritablePath(entry[0]);
        input.workspace.set(entry[0], entry[1]);
      } else {
        if (!dart.includes("class ")) throw new Error("no Dart class returned");
        input.workspace.set(target.path, dart);
      }
      return {
        done: false,
        nextStep: input.step + 1,
        wrote: true,
        tokens,
        cost,
      };
    } catch (error) {
      return {
        done: false,
        nextStep: input.step,
        wrote: false,
        tokens,
        cost,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  if (input.step === routerStep) {
    try {
      const routes = screens.map((screen, index) => {
        const target = screenTarget(input.spec, index);
        const importPath = target.path.replace(/^lib\//, "../");
        return `- ${screen.route} -> ${target.className} from "${importPath}" (${screen.label})`;
      }).join("\n");

      const response = await callDirect(
        models.primary,
        [
          { role: "system", content: system(input, "text") },
          {
            role: "user",
            content:
              "Rewrite lib/app/router.dart only. Keep the appRouterProvider shape. " +
              "Import flutter_riverpod and go_router. Routes:\n" + routes +
              "\nReturn the raw Dart source only, no markdown. Keep it under 120 lines.",
          },
        ],
        input.fetchImpl,
        5000,
        "text",
      );
      addUsage(response.usage);
      const dart = cleanDart(response.content);
      if (dart.startsWith("{")) {
        const payload = parseFilePayload(dart);
        const router = payload.files.find(([path]) => path === "lib/app/router.dart");
        if (!router) throw new Error("router.dart was not returned");
        input.workspace.set("lib/app/router.dart", router[1]);
      } else {
        if (!dart.includes("appRouterProvider")) {
          throw new Error("router.dart was not returned");
        }
        input.workspace.set("lib/app/router.dart", dart);
      }
      return {
        done: false,
        nextStep: qaStep,
        wrote: true,
        tokens,
        cost,
      };
    } catch (error) {
      return {
        done: false,
        nextStep: input.step,
        wrote: false,
        tokens,
        cost,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  if (input.step === qaStep) {
    const qa = validateNativeProject(input.workspace);
    return {
      done: qa.ok,
      nextStep: qa.ok ? input.step : fixStep,
      wrote: false,
      tokens,
      cost,
      error: qa.ok ? undefined : describeQaErrors(qa),
    };
  }

  if (input.step === fixStep) {
    const qa = validateNativeProject(input.workspace);
    try {
      const response = await callDirect(
        models.fallback || models.primary,
        [
          { role: "system", content: system(input) },
          {
            role: "user",
            content: `The QA gate rejected the project:\n${describeQaErrors(qa)}\n` +
              "Return only the files that fix these errors as JSON.",
          },
        ],
        input.fetchImpl,
        8000,
      );
      addUsage(response.usage);
      const payload = parseFilePayload(response.content);
      for (const [path, body] of payload.files) {
        assertWritablePath(path);
        input.workspace.set(path, body);
      }
      return {
        done: false,
        nextStep: finalQaStep,
        wrote: true,
        tokens,
        cost,
      };
    } catch (error) {
      return {
        done: false,
        nextStep: finalQaStep,
        wrote: false,
        tokens,
        cost,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  if (input.step === finalQaStep) {
    const qa = validateNativeProject(input.workspace);
    return {
      done: qa.ok,
      nextStep: input.step,
      wrote: false,
      tokens,
      cost,
      error: qa.ok ? undefined : describeQaErrors(qa),
      fatal: !qa.ok,
    };
  }

  return { done: true, nextStep: input.step, wrote: false, tokens, cost };
}
