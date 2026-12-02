// One model step per HTTP request. A GitHub Actions worker calls this until
// the app (database, screens, router, QA fix) is complete, so no single Edge
// request needs to outlive the 150s limit.

import type { AppSpec } from "../_shared/nativeTypes.ts";
import { requireModelConfig } from "./models.ts";
import { describeQaErrors, validateNativeProject } from "./qa.ts";
import { buildFlutterSystemPrompt } from "./prompts/flutter.ts";
import { assertWritablePath, type Workspace } from "./tools/fs.ts";
import { callDirect, parseFilePayload, pascal } from "./direct.ts";
import { ensureI18n } from "./i18n.ts";
import { missingKeys } from "./i18nKeys.ts";
import { fixDetailRouteParams } from "./routes.ts";
import { fixSignupHash } from "./auth.ts";
import { fixNoArgRoutes, removeStrayDriftImports } from "./cleanup.ts";
import {
  fixDartSource,
  fixDartWorkspace,
  fixLocalDbSchema,
  removeStaleSeed,
} from "./dartFixes.ts";
import { ensureDesignSystem } from "./persist.ts";
import type { CloudPromptContext } from "./supabaseCloud.ts";

export type StepInput = {
  workspace: Workspace;
  spec: AppSpec;
  prompt: string;
  shellFiles: Record<string, string>;
  fetchImpl: typeof fetch;
  step: number;
  tokens: number;
  cost: number;
  errors?: unknown;
  cloud?: CloudPromptContext;
  /** True for a one-time migration of existing local screens to cloud code. */
  migration?: boolean;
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
  skipped?: boolean;
};

const JSON_RULE = `

Return ONLY one JSON object:
{"summary":"one line","files":{"relative/path":"complete file content"}}
No markdown, no prose.`;

const DART_RULE = `

Return ONLY the complete Dart source file. No markdown fences, no JSON,
no explanation. Keep the file under 160 lines and keep it compiling.`;

function system(input: StepInput, format: "json" | "text" = "json"): string {
  return buildFlutterSystemPrompt({
    mode: "generate",
    spec: input.spec,
    files: [...input.workspace.keys()].sort(),
    shellFiles: input.shellFiles,
    cloud: input.cloud,
  }) + (format === "text" ? DART_RULE : JSON_RULE);
}

function cleanDart(content: string): string {
  let value = content.trim();
  if (value.startsWith("```")) {
    value = value.replace(/^```(?:dart)?\s*\n?/i, "").replace(/```\s*$/, "").trim();
  }
  return value;
}

/** Drift imports are not transitive; add the import when a screen uses helpers. */
function ensureDriftImport(content: string): string {
  if (content.includes("package:drift/drift.dart")) {
    return content.replace(
      /import\s+'package:drift\/drift\.dart';/g,
      "import 'package:drift/drift.dart' hide Column;",
    );
  }
  // Only data-aware files need the drift import. A stray import in a widget
  // file makes Column/Table ambiguous.
  if (!content.includes("local_db.dart")) return content;
  const usesDrift = /\b(innerJoin|leftOuterJoin|customSelect|countAll)\b|\.(sum|lower|upper|avg|max|min)\b/;
  if (!usesDrift.test(content)) return content;
  const lines = content.split("\n");
  let lastImport = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim().startsWith("import ")) lastImport = i;
  }
  // Drift exports a Column class too; hide it so Flutter's Column wins.
  const driftImport = "import 'package:drift/drift.dart' hide Column;";
  if (lastImport >= 0) {
    lines.splice(lastImport + 1, 0, driftImport);
  } else {
    lines.unshift(driftImport);
  }
  return lines.join("\n");
}

function screenTarget(spec: AppSpec, index: number) {
  const screen = spec.screens[index];
  // The root route owns home_screen.dart even when onboarding/login comes
  // first in the spec; otherwise two screens could write the same file.
  const hasRoot = spec.screens.some((item) => item.route === "/");
  const isHome = screen.route === "/" || (!hasRoot && index === 0);
  const slug = screen.key.replace(/-/g, "_");
  return {
    screen,
    path: isHome
      ? "lib/features/home/home_screen.dart"
      : `lib/features/${slug}/${slug}_screen.dart`,
    className: isHome ? "HomeScreen" : `${pascal(screen.key)}Screen`,
  };
}

function persistenceError(input: StepInput): string | null {
  if (input.spec.dataModels.length === 0) return null;
  if (input.cloud) {
    const usesCloud = [...input.workspace.entries()].some(([path, content]) =>
      path.startsWith("lib/features/") &&
      /CloudStore|Supabase\.instance|CloudAuth/.test(content)
    );
    if (usesCloud) return null;
    return "Screens must use CloudStore/CloudAuth for user data, not in-memory demo lists.";
  }
  const usesDb = [...input.workspace.entries()].some(([path, content]) =>
    path.startsWith("lib/features/") && /localDb|LocalDb/.test(content)
  );
  if (usesDb) return null;
  return "Screens must use the Drift database (localDb) for user data, not in-memory demo lists.";
}

export async function runDirectStep(input: StepInput): Promise<StepResult> {
  const models = requireModelConfig();
  const screens = input.spec.screens;
  const total = screens.length;
  const hasModels = input.spec.dataModels.length > 0;
  const screenStart = 1;
  const routerStep = screenStart + total;
  const qaStep = routerStep + 1;
  const fixStep = qaStep + 1;
  const finalQaStep = fixStep + 1;

  let tokens = input.tokens;
  let cost = input.cost;

  const addUsage = (usage: Record<string, unknown>) => {
    tokens += Number(usage?.total_tokens ?? 0) || 0;
    const stepCost = Number(usage?.cost ?? 0);
    if (Number.isFinite(stepCost)) cost += stepCost;
  };

  /** A missing translation is a fixable defect, never a fatal QA failure. */
  const repairI18n = async () => {
    if (missingKeys(input.workspace).length === 0) return;
    const i18n = await ensureI18n(input.workspace, input.fetchImpl, {
      appName: String(input.spec.appName ?? ""),
      category: String(input.spec.category ?? ""),
      description: String(input.spec.description ?? ""),
    });
    tokens += i18n.tokens;
    cost += i18n.cost;
  };

  // 0. Database schema (only when the spec has data models).
  if (input.step === 0) {
    // Cloud apps already have their tables and RLS in the connected project.
    if (input.cloud) {
      return { done: false, nextStep: 1, wrote: false, tokens, cost };
    }
    if (!hasModels) {
      return { done: false, nextStep: 1, wrote: false, tokens, cost };
    }
    try {
      const response = await callDirect(
        models.primary,
        [
          { role: "system", content: system(input, "text") },
          {
            role: "user",
            content:
              "Rewrite lib/core/storage/local_db.dart only. Keep the AppSettings table.\n" +
              "Add Drift tables for these data models:\n" +
              JSON.stringify(input.spec.dataModels, null, 2) +
              "\nUse @DriftDatabase(tables: [AppSettings, ...]) and schemaVersion 1.\n" +
              "Map text -> TextColumn, integer -> IntColumn, boolean -> BoolColumn, " +
              "datetime -> DateTimeColumn. Keep the LocalDb.forTesting constructor and " +
              "the useTestLocalDb helper. Return raw Dart only.",
          },
        ],
        input.fetchImpl,
        4000,
        "text",
      );
      addUsage(response.usage);
      const dart = cleanDart(response.content);
      if (!dart.includes("@DriftDatabase") || !dart.includes("class LocalDb")) {
        throw new Error("local_db.dart was not returned");
      }
      removeStaleSeed(input.workspace);
      input.workspace.set(
        "lib/core/storage/local_db.dart",
        fixLocalDbSchema(dart),
      );
      return { done: false, nextStep: 1, wrote: true, tokens, cost };
    } catch (error) {
      return {
        done: false,
        nextStep: 0,
        wrote: false,
        tokens,
        cost,
        error: error instanceof Error ? error.message : String(error),
        fatal: true,
      };
    }
  }

  // 1..n. One screen per step.
  if (input.step >= screenStart && input.step < screenStart + total) {
    const index = input.step - screenStart;
    const target = screenTarget(input.spec, index);
    try {
      const contract = {
        sections: target.screen.sections ?? [],
        states: target.screen.states ?? [],
        actions: target.screen.actions ?? [],
        navigation: target.screen.navigation ?? [],
        data: target.screen.data ?? [],
        tests: target.screen.tests ?? [],
      };
      const dataInstruction = input.cloud
        ? "Import ../../core/cloud/cloud_store.dart and cloud_auth.dart when used. " +
          "Use CloudStore for user data: CloudStore.list('model'), " +
          "CloudStore.insert('model', values), " +
          "CloudStore.update('model', id, values), CloudStore.remove('model', id). " +
          "For login/signup use CloudAuth. The exact model -> table map is in " +
          "the system prompt; never invent a table name and never write SQL. " +
          "Read signed-in state from CloudAuth.user."
        : "Use the Drift database (localDb) from ../../core/storage/local_db.dart for " +
          "user data: query rows and insert/update through localDb. Do not keep a " +
          "static/demo list. The current local_db.dart is in the system prompt, so use " +
          "its real table names.";
      const definesScreen = (text: string) =>
        new RegExp(`class\\s+${target.className}\\b`).test(text);
      const current = input.workspace.get(target.path) ?? "";
      const authScreen = /login|signup|register|profile|account|auth/i.test(
        `${target.screen.key} ${target.screen.label} ${target.screen.route}`,
      );
      const usesLocalData = /\blocalDb\b|\bLocalDb\b|_hash\s*\(/.test(current);
      const needsMigration = (target.screen.data?.length ?? 0) > 0 ||
        authScreen || usesLocalData;
      const alreadyCloud = /CloudStore|CloudAuth|Supabase\.instance/.test(current) &&
        !/\blocalDb\b|\bLocalDb\b|password_hash|_hash\s*\(/.test(current);
      if (input.migration && current && (!needsMigration || alreadyCloud)) {
        return {
          done: false,
          nextStep: input.step + 1,
          wrote: false,
          skipped: true,
          tokens,
          cost,
        };
      }
      const migrationPrompt = input.migration && current
        ? `Migrate the existing screen at ${target.path} to the connected Supabase backend.\n` +
          `Keep class ${target.className}. Screen: ${target.screen.label} — ${target.screen.purpose}. ` +
          `Route: ${target.screen.route}.\n` +
          "Preserve the current UI exactly: every visible label, layout, colour, " +
          "design-system component, private widget and navigation must stay. Only the " +
          "data and auth code may change.\n" +
          "Replace localDb/LocalDb/Drift reads and writes with CloudStore methods " +
          "(CloudStore.list / where / insert / update / remove) using the exact cloud " +
          "tables named in the system prompt. Replace local password hash auth with " +
          "CloudAuth.signIn / signUp / signOut / user. Keep loading, empty, error and " +
          "content states. Do not add or remove screens.\n" +
          "Current file:\n" +
          current.slice(0, 18000) +
          "\n\nReturn the complete raw Dart file only, no markdown."
        : null;
      let dart: string | null = null;
      let last = "";
      for (const model of [models.primary, models.fallback]) {
        if (!model) continue;
        for (let attempt = 0; attempt < 2 && !dart; attempt++) {
          const response = await callDirect(
            model,
            [
              { role: "system", content: system(input, "text") },
              {
                role: "user",
                content:
                  migrationPrompt
                    ? migrationPrompt +
                      (attempt > 0
                        ? ` The previous answer did not define class ${target.className}; return the whole file now.`
                        : "")
                    : (`Write ONLY the complete Dart file for ${target.path}. ` +
                      `Define class ${target.className} (StatelessWidget, StatefulWidget or ConsumerWidget).\n` +
                      `Screen: ${target.screen.label} — ${target.screen.purpose}. ` +
                      `Route: ${target.screen.route}.\n` +
                      `Screen contract (implement every item): ${JSON.stringify(contract)}\n` +
                      "Import '../../design_system/design_system.dart' and use AppScaffold for the " +
                      "page shell, AppButton for buttons, AppTextField for inputs, AppCard for " +
                      "surfaces, AppSectionHeader for sections and AppEmptyState/AppErrorState/" +
                      "AppLoading for the non-content states. Use AppSpacing/AppRadius/AppSizes " +
                      "and Theme.of(context).colorScheme/textTheme. No raw Colors.*, Color(0x...), " +
                      "TextStyle(fontSize:) or magic EdgeInsets values.\n" +
                      dataInstruction + "\n" +
                      "Implement loading, empty, error and content states for data screens. " +
                      "Every button, tap and form action must navigate, save data or change state; " +
                      "no dead buttons. Use go_router path parameters for detail screens.\n" +
                      "Keep it under 160 lines.\n" +
                      "Return the raw Dart source only, no markdown." +
                      (attempt > 0
                        ? ` The previous answer did not define class ${target.className}; return the whole file now.`
                        : "")),
              },
            ],
            input.fetchImpl,
            8000,
            "text",
          );
          addUsage(response.usage);
          last = response.content;
          const cleaned = cleanDart(last);
          if (definesScreen(cleaned)) {
            dart = cleaned;
          } else if (cleaned.startsWith("{")) {
            try {
              const payload = parseFilePayload(cleaned);
              const entry = payload.files.find(([path]) => path.endsWith(".dart"));
              if (
                entry &&
                entry[0] === target.path &&
                definesScreen(entry[1])
              ) {
                assertWritablePath(entry[0]);
                dart = entry[1];
              }
            } catch {
              // fall through to the retry below
            }
          }
        }
        if (dart) break;
      }
      if (!dart) {
        throw new Error(
          `no Dart class returned (len ${last.length}): ${last.slice(0, 300)}`,
        );
      }
      input.workspace.set(
        target.path,
        fixDartSource(ensureDriftImport(dart)),
      );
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
        fatal: true,
      };
    }
  }

  // n+1. Router.
  if (input.step === routerStep) {
    if (input.migration) {
      return { done: false, nextStep: qaStep, wrote: false, tokens, cost };
    }
    try {
      const routes = screens.map((screen, index) => {
        const target = screenTarget(input.spec, index);
        const importPath = target.path.replace(/^lib\//, "../");
        return `- ${screen.route} -> ${target.className} from "${importPath}" (${screen.label})`;
      }).join("\n");

      let routerDart: string | null = null;
      let last = "";
      for (const model of [models.primary, models.fallback]) {
        if (!model) continue;
        for (let attempt = 0; attempt < 2 && !routerDart; attempt++) {
          const response = await callDirect(
            model,
            [
              { role: "system", content: system(input, "text") },
              {
                role: "user",
                content:
                  "Rewrite lib/app/router.dart only. Keep the appRouterProvider shape. " +
                  "Import flutter_riverpod and go_router. Routes:\n" + routes +
                  "\nConstructor calls must match the screen classes exactly: a screen with no " +
                  "constructor parameters is built as const X(); never pass pathParameters to a " +
                  "screen that does not declare that parameter. Detail screens read " +
                  "GoRouterState.of(context).pathParameters themselves. Use path parameters " +
                  "('/detail/:id'), never query strings.\n" +
                  "Return the raw Dart source only, no markdown. Keep it under 120 lines." +
                  (attempt > 0 ? " Return the whole router file now." : ""),
              },
            ],
            input.fetchImpl,
            5000,
            "text",
          );
          addUsage(response.usage);
          last = response.content;
          const cleaned = cleanDart(last);
          if (cleaned.startsWith("{")) {
            try {
              const payload = parseFilePayload(cleaned);
              const router = payload.files.find(([path]) => path === "lib/app/router.dart");
              if (router) routerDart = router[1];
            } catch {
              // fall through to the retry below
            }
          } else if (cleaned.includes("appRouterProvider")) {
            routerDart = cleaned;
          }
        }
        if (routerDart) break;
      }
      if (!routerDart) {
        throw new Error(`router.dart was not returned (len ${last.length}): ${last.slice(0, 300)}`);
      }
      input.workspace.set("lib/app/router.dart", routerDart);
      return { done: false, nextStep: qaStep, wrote: true, tokens, cost };
    } catch (error) {
      return {
        done: false,
        nextStep: input.step,
        wrote: false,
        tokens,
        cost,
        error: error instanceof Error ? error.message : String(error),
        fatal: true,
      };
    }
  }

  // n+2. QA.
  if (input.step === qaStep) {
    fixDartWorkspace(input.workspace);
    await repairI18n();
    const qa = validateNativeProject(input.workspace, input.spec.screens);
    const dbError = qa.ok ? persistenceError(input) : null;
    const ok = qa.ok && !dbError;
    return {
      done: ok,
      nextStep: ok ? input.step : fixStep,
      wrote: false,
      tokens,
      cost,
      error: ok ? undefined : (dbError ?? describeQaErrors(qa)),
    };
  }

  // n+3. One QA fix pass.
  if (input.step === fixStep) {
    const qa = validateNativeProject(input.workspace);
    const dbError = qa.ok ? persistenceError(input) : null;
    let reason = dbError ?? describeQaErrors(qa);

    const i18n = await ensureI18n(input.workspace, input.fetchImpl, {
      appName: String(input.spec.appName ?? ""),
      category: String(input.spec.category ?? ""),
      description: String(input.spec.description ?? ""),
    });
    tokens += i18n.tokens;
    cost += i18n.cost;

    // Known mechanical fixes: Riverpod 3 removed AsyncValue.valueOrNull, and
    // Drift imports are not transitive.
    let replaced = i18n.added > 0 ? 1 : 0;
    replaced += fixDetailRouteParams(input.workspace).length;
    replaced += fixSignupHash(input.workspace).length;
    replaced += fixNoArgRoutes(input.workspace).length;
    for (const [path, content] of input.workspace) {
      const next = ensureDriftImport(content).replace(/\.valueOrNull\b/g, ".value");
      if (next !== content) {
        input.workspace.set(path, next);
        replaced++;
      }
    }
    if (replaced > 0) {
      const after = validateNativeProject(input.workspace);
      const afterDb = after.ok ? persistenceError(input) : null;
      if (after.ok && !afterDb) {
        return { done: false, nextStep: finalQaStep, wrote: true, tokens, cost };
      }
      reason = afterDb ?? describeQaErrors(after);
    }

    let lastError = "";
    for (const model of [models.primary, models.fallback]) {
      if (!model) continue;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await callDirect(
            model,
            [
              { role: "system", content: system(input) },
              {
                role: "user",
                content: `The QA gate rejected the project:\n${reason}\n` +
                  "Return only the files that fix these errors as JSON. " +
                  (attempt > 0 ? "The previous answer was not valid JSON; return one JSON object now." : ""),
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
          return { done: false, nextStep: finalQaStep, wrote: true, tokens, cost };
        } catch (error) {
          lastError = error instanceof Error ? error.message : String(error);
        }
      }
    }
    return {
      done: false,
      nextStep: finalQaStep,
      wrote: false,
      tokens,
      cost,
      error: lastError || "no QA fix returned",
    };
  }

  // n+4. Final QA.
  if (input.step === finalQaStep) {
    fixDartWorkspace(input.workspace);
    await repairI18n();
    const qa = validateNativeProject(input.workspace, input.spec.screens);
    const dbError = qa.ok ? persistenceError(input) : null;
    const ok = qa.ok && !dbError;
    return {
      done: ok,
      nextStep: input.step,
      wrote: false,
      tokens,
      cost,
      error: ok ? undefined : (dbError ?? describeQaErrors(qa)),
      fatal: !ok,
    };
  }

  return { done: true, nextStep: input.step, wrote: false, tokens, cost };
}

export async function runRepairStep(input: StepInput): Promise<StepResult> {
  let tokens = input.tokens;
  let cost = input.cost;

  // Mechanical fixes first: they are free and cover the common build breaks.
  let mechanical = 0;
  if (ensureDesignSystem(input.workspace)) mechanical++;
  // Remove stray imports before the generic drift-hide rewrite.
  mechanical += removeStrayDriftImports(input.workspace).length;
  mechanical += fixDartWorkspace(input.workspace).length;
  mechanical += fixNoArgRoutes(input.workspace).length;
  mechanical += fixDetailRouteParams(input.workspace).length;
  mechanical += fixSignupHash(input.workspace).length;
  for (const [path, content] of input.workspace) {
    const next = ensureDriftImport(content).replace(/\.valueOrNull\b/g, ".value");
    if (next !== content) {
      input.workspace.set(path, next);
      mechanical++;
    }
  }
  if (mechanical > 0) {
    return { done: false, nextStep: 0, wrote: true, tokens, cost };
  }

  const raw = JSON.stringify(input.errors ?? []);
  const errorLines = raw
    .split("\\n")
    .filter((line) => line.includes("error") && /lib\/[A-Za-z0-9_\/.\-]+\.dart/.test(line))
    .join("\n");
  const listed = errorLines.length > 0 ? errorLines : raw;
  const found = [...new Set(
    [...listed.matchAll(/lib\/[A-Za-z0-9_\/.\-]+\.dart/g)].map((match) => match[0]),
  )].filter((path) =>
    !path.endsWith(".g.dart") &&
    path !== "lib/main.dart"
  );
  const files = found.slice(0, 12);

  if (files.length === 0) {
    return {
      done: false,
      nextStep: 0,
      wrote: false,
      tokens,
      cost,
      error: "No Dart file paths were found in the build errors.",
      fatal: true,
    };
  }

  if (input.step < files.length) {
    const file = files[input.step];
    const models = requireModelConfig();
    const usage = (response: { usage?: Record<string, unknown> }) => {
      tokens += Number(response.usage?.total_tokens ?? 0) || 0;
      const stepCost = Number(response.usage?.cost ?? 0);
      if (Number.isFinite(stepCost)) cost += stepCost;
    };
    const payload = (content: string): string | null => {
      const dart = cleanDart(content);
      const isFile = (text: string) =>
        text.length > 60 &&
        (text.includes("class ") || /\b(import|library|part)\s+['"]/.test(text));
      if (isFile(dart)) return dart;
      if (dart.startsWith("{")) {
        try {
          const parsed = parseFilePayload(dart);
          const entry = parsed.files.find(([path]) => path.endsWith(".dart"));
          if (entry && isFile(entry[1])) return entry[1];
        } catch {
          // fall through to the retry below
        }
      }
      return null;
    };
    const current = input.workspace.get(file) ?? "";
    let lastContent = "";
    const messages = (hint: string) => [
      { role: "system" as const, content: system(input, "text") },
      {
        role: "user" as const,
        content:
          "The native build failed. Errors:\n" +
          raw.slice(0, 6000) +
          `\n\nCurrent content of ${file}:\n` +
          current.slice(0, 14000) +
          `\n\nRewrite ONLY ${file} so it fixes the errors in that file. ` +
          "Keep every other file unchanged. Return the complete raw Dart file only, " +
          "no markdown, no explanation. " + hint,
      },
    ];

    try {
      let dart: string | null = null;
      for (const model of [models.primary, models.fallback]) {
        if (!model) continue;
        for (let attempt = 0; attempt < 2 && !dart; attempt++) {
          const response = await callDirect(
            model,
            messages(attempt === 0
              ? "Return the complete file, starting with its imports."
              : "The previous answer was empty or not a Dart class. Return the whole file now."),
            input.fetchImpl,
            8000,
            "text",
          );
          usage(response);
          lastContent = response.content;
          dart = payload(response.content);
        }
        if (dart) break;
      }
      if (!dart) {
        throw new Error(
          `no Dart class returned (len ${lastContent.length}): ${lastContent.slice(0, 300)}`,
        );
      }
      input.workspace.set(file, fixDartSource(ensureDriftImport(dart)));
      return { done: false, nextStep: input.step + 1, wrote: true, tokens, cost };
    } catch (error) {
      return {
        done: false,
        nextStep: input.step,
        wrote: false,
        tokens,
        cost,
        error: error instanceof Error ? error.message : String(error),
        fatal: true,
      };
    }
  }

  if (missingKeys(input.workspace).length > 0) {
    const i18n = await ensureI18n(input.workspace, input.fetchImpl, {
      appName: String(input.spec.appName ?? ""),
      category: String(input.spec.category ?? ""),
      description: String(input.spec.description ?? ""),
    });
    tokens += i18n.tokens;
    cost += i18n.cost;
  }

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
