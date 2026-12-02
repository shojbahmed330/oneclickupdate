// Native agent HTTP entry.
//   generate: compile the spec, then dispatch the GitHub generation worker
//   step:     one short model step, called by that worker
//   fail:     worker reports a failed run
//   repair:   SSE agent used by the repair factory
// Auth: user Bearer token, or x-native-internal-secret for worker/repair calls.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  jsonResponse,
  NATIVE_CORS,
  normalizeBuildRepo,
} from "../_shared/nativeBuild.ts";
import { withSentry } from "../_shared/sentry.ts";
import { compileSpec } from "./spec.ts";
import { readModelConfig } from "./models.ts";
import {
  addChatMessage,
  createNativeRun,
  failRun,
  ensureDesignSystem,
  loadProjectFiles,
  saveAppSpec,
  saveProjectFiles,
  seedBaseFiles,
  updateRun,
} from "./persist.ts";
import { runNativeAgent } from "./runNativeAgent.ts";
import { runDirectStep, runRepairStep } from "./step.ts";
import { applyEdit, EditUnsupported } from "./edit.ts";
import { ensureI18n } from "./i18n.ts";
import { seedEcommerce } from "./seedEcommerce.ts";
import { seedFromSpec } from "./seedGeneric.ts";
import { ensureTestFiles } from "./tests.ts";
import { fixDetailRouteParams } from "./routes.ts";
import { fixSignupHash } from "./auth.ts";
import { fixNoArgRoutes, removeStrayDriftImports } from "./cleanup.ts";
import {
  fixDartWorkspace,
  fixLocalDbSchema,
  removeStaleSeed,
} from "./dartFixes.ts";
import {
  createPlanSteps,
  editPlan,
  generationPlan,
  planKeyForStep,
  updatePlanStep,
} from "./plan.ts";
import {
  applyCloudBase,
  buildCloudRuntime,
  CLOUD_CONFIG_PATH,
  cloudPromptContext,
  isCloudMigrationPrompt,
  isCloudSpec,
  loadCloudLink,
  normalizeCloudSpec,
  provisionCloudRuntime,
  type CloudRuntime,
} from "./supabaseCloud.ts";

type AgentMode = "generate" | "repair" | "step" | "fail" | "edit" | "ready" | "i18n" | "seed" | "routes" | "auth" | "cleanup" | "cloud";

type AgentBody = {
  projectId?: string;
  prompt?: string;
  mode?: AgentMode;
  spec?: any;
  errors?: unknown;
  runId?: string;
  userId?: string;
  language?: string;
  error?: string;
  repair?: boolean | string;
};

const SHELL_PATHS = [
  "lib/app/app.dart",
  "lib/app/router.dart",
  "lib/core/i18n.dart",
  "lib/core/storage/local_db.dart",
  "lib/features/home/home_screen.dart",
];

async function dispatchNativeGeneration(input: {
  projectId: string;
  userId: string;
  runId: string;
  supabaseUrl: string;
  internalSecret: string;
}): Promise<{ ok: boolean; detail?: string }> {
  const pat = Deno.env.get("GITHUB_BUILD_PAT");
  const repo = normalizeBuildRepo(Deno.env.get("GITHUB_BUILD_REPO"));
  const workflow = Deno.env.get("GITHUB_NATIVE_GENERATE_WORKFLOW")?.trim() ||
    "native-generate.yml";
  const ref = Deno.env.get("GITHUB_BUILD_REF")?.trim() || "main";
  if (!pat || !repo || !input.internalSecret) {
    return { ok: false, detail: "Native worker is not configured" };
  }

  const dispatch = await fetch(
    `https://api.github.com/repos/${repo}/actions/workflows/${encodeURIComponent(workflow)}/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${pat}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ref,
        inputs: {
          run_id: input.runId,
          project_id: input.projectId,
          user_id: input.userId,
          agent_url: `${input.supabaseUrl}/functions/v1/native-agent`,
        },
      }),
    },
  );
  if (!dispatch.ok) {
    return {
      ok: false,
      detail: `GitHub worker dispatch failed (${dispatch.status}): ${
        (await dispatch.text()).slice(0, 300)
      }`,
    };
  }
  return { ok: true };
}

Deno.serve(withSentry("native-agent", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: NATIVE_CORS });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const admin = createClient(
    supabaseUrl,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  let body: AgentBody;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  const projectId = body.projectId;
  if (!projectId) return jsonResponse({ error: "projectId required" }, 400);

  const mode: AgentMode =
    body.mode === "repair" || body.mode === "step" || body.mode === "fail" ||
      body.mode === "edit" || body.mode === "ready" || body.mode === "i18n" ||
      body.mode === "seed" || body.mode === "routes" || body.mode === "auth" ||
      body.mode === "cleanup" || body.mode === "cloud"
      ? body.mode
      : "generate";
  const prompt = String(body.prompt ?? "").slice(0, 4000);
  if (!prompt && (mode === "generate" || mode === "edit")) {
    return jsonResponse({ error: "prompt required" }, 400);
  }

  const internalSecret = Deno.env.get("NATIVE_INTERNAL_SECRET");
  const providedInternal = req.headers.get("x-native-internal-secret");
  const isInternal = Boolean(internalSecret && providedInternal === internalSecret);

  let userId: string;
  if (isInternal) {
    if (!body.userId) return jsonResponse({ error: "userId required" }, 400);
    userId = body.userId;
  } else {
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data, error } = await userClient.auth.getUser();
    if (error || !data.user) return jsonResponse({ error: "Unauthorized" }, 401);
    userId = data.user.id;
  }

  const { data: project } = await admin
    .from("projects")
    .select("id, user_id")
    .eq("id", projectId)
    .maybeSingle();
  if (!project) return jsonResponse({ error: "Project not found" }, 404);
  if (project.user_id !== userId) return jsonResponse({ error: "Not your project" }, 403);

  // ── Incremental edit ─────────────────────────────────────────────────
  // Theme colours are deterministic: no project code goes to a model.
  if (mode === "edit") {
    const { data: specRow } = await admin
      .from("app_specs")
      .select("spec")
      .eq("project_id", projectId)
      .maybeSingle();
    if (!specRow?.spec) {
      return jsonResponse({ error: "Not a native project" }, 400);
    }
    const { data: active } = await admin
      .from("native_runs")
      .select("id, status")
      .eq("project_id", projectId)
      .in("status", ["spec", "generating", "building", "repairing"])
      .limit(1);
    if ((active ?? []).length > 0) {
      return jsonResponse({
        error: "run_in_progress",
        message: "A run is already in progress. Wait for it to finish.",
      }, 409);
    }
    const workspace = await loadProjectFiles(admin, projectId);
    if (workspace.size === 0) {
      return jsonResponse({ error: "This project has no generated files yet." }, 400);
    }
    ensureDesignSystem(workspace);

    let spec = specRow.spec as Record<string, unknown>;
    const cloudLink = await loadCloudLink(admin, projectId, userId);
    if (cloudLink) {
      const before = JSON.stringify(spec);
      spec = normalizeCloudSpec(spec as any) as Record<string, unknown>;
      if (JSON.stringify(spec) !== before) {
        await saveAppSpec(admin, projectId, userId, spec, String(spec.language ?? "en"));
      }
    }

    const wantsMigration = isCloudMigrationPrompt(prompt);
    if (wantsMigration && !cloudLink) {
      return jsonResponse({
        error: "supabase_not_linked",
        message:
          "Connect your Supabase backend to this OneClick project first, then send the command again.",
      }, 400);
    }
    if (wantsMigration && cloudLink) {
      if (!isCloudSpec(spec as any)) {
        return jsonResponse({
          error: "cloud_not_enabled",
          message:
            "The app spec has no account screens or Supabase data models to migrate.",
        }, 400);
      }
      try {
        const cloud = await provisionCloudRuntime(admin, cloudLink, spec as any);
        applyCloudBase(workspace, cloud, spec as any);
        const specId = await saveAppSpec(
          admin,
          projectId,
          userId,
          spec,
          String(spec.language ?? "en"),
        );
        await saveProjectFiles(admin, projectId, userId, workspace);

        const runId = await createNativeRun(admin, {
          projectId,
          userId,
          prompt,
          model: "cloud-migrate",
          specId: null,
          stage: "generate",
        });
        await updateRun(admin, runId, {
          spec_id: specId,
          status: "generating",
          stage: "generate",
          generation_step: 0,
        });
        await createPlanSteps(admin, projectId, runId, generationPlan(spec as any));

        const dispatched = await dispatchNativeGeneration({
          projectId,
          userId,
          runId,
          supabaseUrl,
          internalSecret: internalSecret ?? "",
        });
        if (!dispatched.ok) {
          await failRun(admin, runId, dispatched.detail ?? "Native worker dispatch failed");
          return jsonResponse({ error: "worker_dispatch_failed", message: dispatched.detail }, 502);
        }

        await addChatMessage(admin, {
          projectId,
          userId,
          role: "user",
          content: prompt,
          metadata: { runId },
        });
        await addChatMessage(admin, {
          projectId,
          userId,
          role: "assistant",
          content:
            `Supabase migration started in ${cloud.projectRef}: ` +
            `${cloud.tables.length} tables with RLS. Migrating the existing screens ` +
            "to CloudAuth/CloudStore while keeping their UI.",
          metadata: { runId, cloud: true, tables: cloud.tables.map((table) => table.table) },
        });
        return jsonResponse({
          runId,
          migrated: true,
          status: "generating",
          projectRef: cloud.projectRef,
          tables: cloud.tables.map((table) => table.table),
          changedFiles: [],
        });
      } catch (error) {
        return jsonResponse({
          error: "cloud_migration_failed",
          message: error instanceof Error ? error.message : String(error),
        }, 400);
      }
    }

    const cloud = cloudLink && isCloudSpec(spec as any)
      ? buildCloudRuntime(cloudLink, spec as any)
      : null;
    if (cloud && !workspace.has(CLOUD_CONFIG_PATH)) {
      applyCloudBase(workspace, cloud, spec as any);
      await saveProjectFiles(admin, projectId, userId, workspace);
    }

    try {
      const result = await applyEdit(admin, {
        projectId,
        userId,
        prompt,
        spec,
        workspace,
        fetchImpl: fetch,
        cloud: cloud ? cloudPromptContext(cloud) : undefined,
      });
      return jsonResponse(result);
    } catch (error) {
      if (error instanceof EditUnsupported) {
        return jsonResponse({
          error: "unsupported_edit",
          message: error.message,
        }, 422);
      }
      return jsonResponse({
        error: "edit_failed",
        message: error instanceof Error ? error.message : String(error),
      }, 500);
    }
  }

  // ── Provision the linked Supabase project ────────────────────────────
  // Deterministic: the same spec that generation uses becomes tables + RLS in
  // the user's own Supabase project. No SQL is sent to a model.
  if (mode === "cloud") {
    const { data: specRow } = await admin
      .from("app_specs")
      .select("spec")
      .eq("project_id", projectId)
      .maybeSingle();
    if (!specRow?.spec) return jsonResponse({ error: "Not a native project" }, 400);
    const spec = normalizeCloudSpec(specRow.spec as any);
    if (!isCloudSpec(spec)) {
      return jsonResponse({
        error: "cloud_not_enabled",
        message: "This app has no Supabase auth or data models in its spec.",
      }, 400);
    }
    const link = await loadCloudLink(admin, projectId, userId);
    if (!link) {
      return jsonResponse({
        error: "supabase_not_linked",
        message: "Link your Supabase project to this OneClick project first.",
      }, 400);
    }

    const workspace = await loadProjectFiles(admin, projectId);
    if (workspace.size === 0) seedBaseFiles(workspace);
    ensureDesignSystem(workspace);
    try {
      const cloud = await provisionCloudRuntime(admin, link, spec);
      const changed = applyCloudBase(workspace, cloud, spec);
      await saveProjectFiles(admin, projectId, userId, workspace);
      await saveAppSpec(admin, projectId, userId, spec, String(spec.language ?? "en"));

      const runId = await createNativeRun(admin, {
        projectId,
        userId,
        prompt: "Provision the linked Supabase backend",
        model: "cloud",
        specId: null,
        stage: "edit",
      });
      await updateRun(admin, runId, { status: "code_ready", stage: "code_ready" });
      await createPlanSteps(
        admin,
        projectId,
        runId,
        editPlan(`Provisioned ${cloud.tables.length} Supabase tables with RLS`),
      );
      await addChatMessage(admin, {
        projectId,
        userId,
        role: "assistant",
        content:
          `Supabase is ready in ${cloud.projectRef}: ${cloud.tables.length} ` +
          "tables with row-level security. Login and signup can use this backend. " +
          "Build the APK when ready.",
        metadata: { runId, cloud: true, tables: cloud.tables.map((table) => table.table) },
      });
      return jsonResponse({
        ok: true,
        projectRef: cloud.projectRef,
        tables: cloud.tables.map((table) => table.table),
        changed,
      });
    } catch (error) {
      return jsonResponse({
        error: "cloud_provision_failed",
        message: error instanceof Error ? error.message : String(error),
      }, 400);
    }
  }

  // ── Localization repair for an existing project ──────────────────────
  if (mode === "i18n") {
    const { data: specRow } = await admin
      .from("app_specs")
      .select("spec")
      .eq("project_id", projectId)
      .maybeSingle();
    if (!specRow?.spec) return jsonResponse({ error: "Not a native project" }, 400);
    const workspace = await loadProjectFiles(admin, projectId);
    if (workspace.size === 0) return jsonResponse({ error: "No generated files" }, 400);

    const spec = specRow.spec as Record<string, unknown>;
    const result = await ensureI18n(workspace, fetch, {
      appName: String(spec.appName ?? ""),
      category: String(spec.category ?? ""),
      description: String(spec.description ?? ""),
    });
    const testFiles = ensureTestFiles(workspace, { ecommerce: false });
    if (result.added === 0 && testFiles.length === 0) {
      return jsonResponse({ ok: true, added: 0, missing: result.missing });
    }
    await saveProjectFiles(admin, projectId, userId, workspace);

    const runId = await createNativeRun(admin, {
      projectId,
      userId,
      prompt: "Add missing translations",
      model: "i18n",
      specId: null,
      stage: "edit",
    });
    await updateRun(admin, runId, {
      status: "code_ready",
      stage: "code_ready",
      tokens: result.tokens,
      cost_estimate: Number(result.cost.toFixed(6)),
    });
    await createPlanSteps(
      admin,
      projectId,
      runId,
      editPlan(
        result.added > 0
          ? `Added ${result.added} translations`
          : "Added the i18n coverage test",
      ),
    );
    await addChatMessage(admin, {
      projectId,
      userId,
      role: "assistant",
      content:
        (result.added > 0
          ? `Added ${result.added} missing translations to English and Bangla. `
          : "Added the i18n coverage test. ") +
        (testFiles.length > 0 ? "Added a test that blocks missing keys. " : "") +
        "No screen was regenerated; build the APK when you are ready.",
      metadata: { runId, i18n: true },
    });
    return jsonResponse({ runId, added: result.added, missing: result.missing.length });
  }

  // ── Demo seed for the e-commerce archetype ───────────────────────────
  if (mode === "seed") {
    const { data: specRow } = await admin
      .from("app_specs")
      .select("spec")
      .eq("project_id", projectId)
      .maybeSingle();
    if (!specRow?.spec) return jsonResponse({ error: "Not a native project" }, 400);
    const workspace = await loadProjectFiles(admin, projectId);
    if (workspace.size === 0) return jsonResponse({ error: "No generated files" }, 400);
    const seedLink = await loadCloudLink(admin, projectId, userId);
    if (seedLink && isCloudSpec(specRow.spec as any)) {
      return jsonResponse({
        error: "seed_unavailable",
        message: "Demo rows are not inserted into the connected Supabase project.",
      }, 422);
    }

    try {
      const db = workspace.get("lib/core/storage/local_db.dart") ?? "";
      const ecommerce =
        /class Products extends Table/.test(db) && /class Users extends Table/.test(db);
      const seeded = ecommerce
        ? { ...seedEcommerce(workspace), rows: 0, domain: "e-commerce" }
        : await seedFromSpec(workspace, specRow.spec as Record<string, unknown>, fetch);
      const rows = "products" in seeded ? seeded.products : seeded.rows;
      const domain = seeded.domain;
      if (seeded.changed.length === 0) {
        return jsonResponse({ ok: true, rows: 0, domain });
      }
      await saveProjectFiles(admin, projectId, userId, workspace);

      const runId = await createNativeRun(admin, {
        projectId,
        userId,
        prompt: "Seed demo data",
        model: "seed",
        specId: null,
        stage: "edit",
      });
      await updateRun(admin, runId, {
        status: "code_ready",
        stage: "code_ready",
      });
      await createPlanSteps(
        admin,
        projectId,
        runId,
        editPlan(`Seeded ${rows} demo rows (${domain})`),
      );
      await addChatMessage(admin, {
        projectId,
        userId,
        role: "assistant",
        content: ecommerce
          ? `Added ${rows} demo products, four categories and a demo account ` +
            "(demo@shopwave.app / password). The screens are unchanged; build the APK when ready."
          : `Added ${rows} demo rows across ${"tables" in seeded ? seeded.tables : 0} tables for ${domain}. ` +
            "The screens are unchanged; build the APK when ready.",
        metadata: { runId, seed: true, domain },
      });
      return jsonResponse({ runId, rows, changed: seeded.changed, domain });
    } catch (error) {
      if (error instanceof EditUnsupported) {
        return jsonResponse({ error: "seed_unavailable", message: error.message }, 422);
      }
      return jsonResponse({
        error: "seed_failed",
        message: error instanceof Error ? error.message : String(error),
      }, 500);
    }
  }

  // ── Deterministic navigation repair ──────────────────────────────────
  if (mode === "routes") {
    const workspace = await loadProjectFiles(admin, projectId);
    if (workspace.size === 0) return jsonResponse({ error: "No generated files" }, 400);
    const changed = fixDetailRouteParams(workspace);
    if (changed.length === 0) return jsonResponse({ ok: true, changed: [] });
    await saveProjectFiles(admin, projectId, userId, workspace);

    const runId = await createNativeRun(admin, {
      projectId,
      userId,
      prompt: "Fix detail navigation links",
      model: "route-fix",
      specId: null,
      stage: "edit",
    });
    await updateRun(admin, runId, { status: "code_ready", stage: "code_ready" });
    await createPlanSteps(
      admin,
      projectId,
      runId,
      editPlan(`Fixed ${changed.length} detail links`),
    );
    await addChatMessage(admin, {
      projectId,
      userId,
      role: "assistant",
      content:
        `Fixed ${changed.length} product/order links to use path parameters. ` +
        "No screen was regenerated; build the APK when ready.",
      metadata: { runId, routes: changed },
    });
    return jsonResponse({ runId, changed });
  }

  // ── Signup/login hash repair ─────────────────────────────────────────
  if (mode === "auth") {
    const workspace = await loadProjectFiles(admin, projectId);
    if (workspace.size === 0) return jsonResponse({ error: "No generated files" }, 400);
    const changed = fixSignupHash(workspace);
    if (changed.length === 0) return jsonResponse({ ok: true, changed: [] });
    await saveProjectFiles(admin, projectId, userId, workspace);

    const runId = await createNativeRun(admin, {
      projectId,
      userId,
      prompt: "Fix the signup password hash",
      model: "auth-fix",
      specId: null,
      stage: "edit",
    });
    await updateRun(admin, runId, { status: "code_ready", stage: "code_ready" });
    await createPlanSteps(admin, projectId, runId, editPlan("Fixed signup password hash"));
    await addChatMessage(admin, {
      projectId,
      userId,
      role: "assistant",
      content:
        "Signup and login now use the same password hash, so a new account can sign in. " +
        "Build the APK when ready.",
      metadata: { runId, auth: changed },
    });
    return jsonResponse({ runId, changed });
  }

  // ── Remove stray Drift imports ───────────────────────────────────────
  if (mode === "cleanup") {
    const workspace = await loadProjectFiles(admin, projectId);
    if (workspace.size === 0) return jsonResponse({ error: "No generated files" }, 400);
    const changed = new Set<string>();
    if (ensureDesignSystem(workspace)) changed.add("lib/design_system");
    for (const path of removeStrayDriftImports(workspace)) changed.add(path);
    for (const path of fixNoArgRoutes(workspace)) changed.add(path);
    for (const path of removeStaleSeed(workspace)) changed.add(path);
    for (const path of fixDartWorkspace(workspace)) changed.add(path);
    const db = workspace.get("lib/core/storage/local_db.dart");
    if (db) {
      const fixed = fixLocalDbSchema(db);
      if (fixed !== db) {
        workspace.set("lib/core/storage/local_db.dart", fixed);
        changed.add("lib/core/storage/local_db.dart");
      }
    }
    const paths = [...changed];
    if (paths.length === 0) return jsonResponse({ ok: true, changed: [] });
    await saveProjectFiles(admin, projectId, userId, workspace);

    const runId = await createNativeRun(admin, {
      projectId,
      userId,
      prompt: "Deterministic code repairs",
      model: "cleanup",
      specId: null,
      stage: "edit",
    });
    await updateRun(admin, runId, { status: "code_ready", stage: "code_ready" });
    await createPlanSteps(admin, projectId, runId, editPlan(`Cleaned ${paths.length} files`));
    await addChatMessage(admin, {
      projectId,
      userId,
      role: "assistant",
      content: `Applied deterministic code repairs to ${paths.join(", ")}. Build the APK when ready.`,
      metadata: { runId, cleanup: paths },
    });
    return jsonResponse({ runId, changed: paths });
  }

  // ── Worker step / failure reporting ───────────────────────────────────
  if (mode === "step" || mode === "fail" || mode === "ready") {
    if (!isInternal) return jsonResponse({ error: "Forbidden" }, 403);
    const runId = body.runId;
    if (!runId) return jsonResponse({ error: "runId required" }, 400);

    const { data: run } = await admin
      .from("native_runs")
      .select("id, project_id, user_id, status, attempt, generation_step, tokens, cost_estimate, prompt, error, model")
      .eq("id", runId)
      .maybeSingle();
    if (!run) return jsonResponse({ error: "Run not found" }, 404);
    if (run.user_id !== userId || run.project_id !== projectId) {
      return jsonResponse({ error: "Run mismatch" }, 403);
    }

    if (mode === "fail") {
      const message = String(body.error ?? "Native generation failed").slice(0, 2000);
      // Keep the build errors that started a repair so a retry can reuse them.
      const previous = Array.isArray(run.error) ? run.error : [];
      const known = previous.some((item: any) => String(item?.message ?? "") === message);
      const merged = known ? previous : [...previous, { stage: "generating", message }];
      await updateRun(admin, runId, {
        status: "failed",
        error: merged.slice(-50),
        finished_at: new Date().toISOString(),
      });
      await addChatMessage(admin, {
        projectId,
        userId,
        role: "assistant",
        content: `Native generation failed: ${message}`,
        metadata: { runId },
      }).catch(() => {});
      return jsonResponse({ ok: true });
    }

    if (mode === "ready") {
      if (run.status === "ready") return jsonResponse({ ok: true });
      const wasRepairing = run.status === "repairing";
      await updateRun(admin, runId, {
        status: "code_ready",
        stage: "code_ready",
      });

      // The user already approved an APK build; a repair of that build is a
      // retry of the same approval, not a new automatic build.
      if (wasRepairing) {
        await updatePlanStep(admin, runId, "build", {
          status: "running",
          detail: "Rebuilding after repair",
        });
        let rebuilt = false;
        try {
          const response = await fetch(
            `${supabaseUrl}/functions/v1/trigger-native-build`,
            {
              method: "POST",
              headers: {
                "content-type": "application/json",
                "x-native-internal-secret": Deno.env.get("NATIVE_INTERNAL_SECRET") ?? "",
              },
              body: JSON.stringify({
                projectId: run.project_id,
                runId,
                userId: run.user_id,
                attempt: Number(run.attempt ?? 1),
              }),
            },
          );
          rebuilt = response.ok;
          if (!rebuilt) {
            console.warn("auto rebuild failed", response.status, await response.text());
          }
        } catch (error) {
          console.warn("auto rebuild failed", error);
        }
        await addChatMessage(admin, {
          projectId,
          userId,
          role: "assistant",
          content: rebuilt
            ? "Repair applied. Rebuilding the APK…"
            : "Repair applied. Press Build APK to rebuild.",
          metadata: { runId, autoRebuild: rebuilt },
        }).catch(() => {});
        return jsonResponse({ ok: true, autoRebuild: rebuilt });
      }

      await updatePlanStep(admin, runId, "build", {
        status: "pending",
        detail: "Waiting for your approval",
      });
      await addChatMessage(admin, {
        projectId,
        userId,
        role: "assistant",
        content:
          "I finished everything in the plan. Review the checklist, then press " +
          "Build APK when you want an APK. I won't build it automatically.",
        metadata: { runId, readyToBuild: true },
      }).catch(() => {});
      return jsonResponse({ ok: true });
    }

    if (run.status === "cancelled") return jsonResponse({ error: "Run cancelled" }, 409);

    const { data: specRow } = await admin
      .from("app_specs")
      .select("spec")
      .eq("project_id", projectId)
      .maybeSingle();
    if (!specRow?.spec) return jsonResponse({ error: "App spec missing" }, 500);
    let spec = specRow.spec as any;
    const repair = body.repair === true || body.repair === "true";

    // Ensure every screen's data name has a model so the database step runs.
    if (!repair && Array.isArray(spec.dataModels) && Array.isArray(spec.screens)) {
      const names = new Set(spec.dataModels.map((model: any) => String(model?.name)));
      for (const screen of spec.screens) {
        for (const data of Array.isArray(screen?.data) ? screen.data : []) {
          const name = String(data);
          if (!names.has(name)) {
            names.add(name);
            spec.dataModels.push({
              name,
              storage: "local",
              fields: [
                { name: "title", type: "text", required: true },
                { name: "created_at", type: "datetime", required: true },
              ],
            });
          }
        }
      }
    }

    const workspace = await loadProjectFiles(admin, projectId);
    if (workspace.size === 0) seedBaseFiles(workspace);
    ensureDesignSystem(workspace);
    const shellFiles = Object.fromEntries(
      SHELL_PATHS.map((path) => [path, workspace.get(path) ?? ""]),
    );

    // A repair is driven by the failed build's own errors; the run row may
    // have been overwritten by an earlier repair failure.
    let repairErrors: unknown = run.error ?? [];
    if (repair) {
      const { data: failedBuild } = await admin
        .from("native_builds")
        .select("error")
        .eq("run_id", runId)
        .eq("status", "failed")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (failedBuild?.error) repairErrors = failedBuild.error;
    }

    const cloudLink = await loadCloudLink(admin, projectId, userId);
    let cloud: CloudRuntime | null = null;
    if (cloudLink) {
      const before = JSON.stringify(spec);
      spec = normalizeCloudSpec(spec);
      if (JSON.stringify(spec) !== before) {
        await saveAppSpec(admin, projectId, userId, spec, String(spec.language ?? "en"));
      }
    }
    if (cloudLink && isCloudSpec(spec)) {
      cloud = buildCloudRuntime(cloudLink, spec);
      if (!workspace.has(CLOUD_CONFIG_PATH)) {
        try {
          cloud = await provisionCloudRuntime(admin, cloudLink, spec);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          await addChatMessage(admin, {
            projectId,
            userId,
            role: "assistant",
            content: `Supabase setup failed: ${message}`,
            metadata: { runId },
          }).catch(() => {});
          return jsonResponse({ done: false, fatal: true, nextStep: 0, error: message });
        }
      }
      applyCloudBase(workspace, cloud, spec);
    } else if (!cloudLink && isCloudSpec(spec)) {
      const message =
        "This app needs Supabase, but no backend is linked. Connect a Supabase " +
        "project from the app, then retry generation.";
      return jsonResponse({ done: false, fatal: true, nextStep: 0, error: message });
    }
    const cloudPrompt = cloud ? cloudPromptContext(cloud) : undefined;

    const result = repair
      ? await runRepairStep({
        workspace,
        spec,
        prompt: String(run.prompt ?? prompt),
        shellFiles,
        fetchImpl: fetch,
        step: Number(run.generation_step ?? 0),
        tokens: Number(run.tokens ?? 0),
        cost: Number(run.cost_estimate ?? 0),
        errors: repairErrors,
        cloud: cloudPrompt,
      })
      : await runDirectStep({
        workspace,
        spec,
        prompt: String(run.prompt ?? prompt),
        shellFiles,
        fetchImpl: fetch,
        step: Number(run.generation_step ?? 0),
        tokens: Number(run.tokens ?? 0),
        cost: Number(run.cost_estimate ?? 0),
        cloud: cloudPrompt,
        migration: String(run.model ?? "") === "cloud-migrate",
      });

    // A model must never be able to replace the connector files or the public
    // key with something it invented.
    if (cloud) applyCloudBase(workspace, cloud, spec);
    await saveProjectFiles(admin, projectId, userId, workspace);

    if (!repair) {
      const planKey = planKeyForStep(spec, Number(run.generation_step ?? 0));
      if (planKey && planKey !== "spec") {
        const status = result.error ? "failed" : (result.done || result.wrote || result.skipped ? "done" : "running");
        await updatePlanStep(admin, runId, planKey, {
          status,
          detail: result.error ?? null,
        });
      }
    }

    const totalSteps = repair ? 2 : spec.screens.length + 5;
    const patch: Record<string, unknown> = {
      generation_step: result.nextStep,
      stage: repair
        ? `repair:${result.nextStep + 1}`
        : `gen:${Math.min(result.nextStep + 1, totalSteps)}/${totalSteps}`,
      tokens: result.tokens,
      cost_estimate: Number(result.cost.toFixed(6)),
      status: repair ? "repairing" : "generating",
    };

    if (result.fatal) {
      const previous = Array.isArray(run.error) ? run.error : [];
      const known = previous.some((item: any) => String(item?.message ?? "") === result.error);
      await updateRun(admin, runId, {
        ...patch,
        status: "failed",
        error: (known ? previous : [...previous, { stage: "generating", message: result.error }]).slice(-50),
        finished_at: new Date().toISOString(),
      });
      await addChatMessage(admin, {
        projectId,
        userId,
        role: "assistant",
        content: `The generated app failed the QA gate: ${result.error}`,
        metadata: { runId },
      }).catch(() => {});
      return jsonResponse({
        done: false,
        fatal: true,
        nextStep: result.nextStep,
        error: result.error,
      });
    }

    if (result.done) {
      await updateRun(admin, runId, { ...patch, stage: "generated" });
      await addChatMessage(admin, {
        projectId,
        userId,
        role: "assistant",
        content: repair
          ? "Repair applied. Rebuilding the APK…"
          : "The Flutter app is generated. Starting the APK build…",
        metadata: { runId },
      }).catch(() => {});
    } else {
      await updateRun(admin, runId, patch);
    }

    return jsonResponse({
      done: result.done,
      fatal: false,
      nextStep: result.nextStep,
      error: result.error ?? null,
    });
  }

  let runId = body.runId ?? "";
  if (!runId) {
    if (mode === "repair") return jsonResponse({ error: "runId required for repair" }, 400);
    const models = readModelConfig();
    runId = await createNativeRun(admin, {
      projectId,
      userId,
      prompt,
      model: models.primary || "unconfigured",
      specId: null,
      stage: "spec",
    });
  }

  if (mode === "generate") {
    try {
      let spec = body.spec ?? await compileSpec(prompt, { language: body.language });
      const cloudLink = await loadCloudLink(admin, projectId, userId);
      if (cloudLink) {
        spec = normalizeCloudSpec(spec);
      }
      if (!cloudLink && isCloudSpec(spec)) {
        throw new Error(
          "This app needs a Supabase backend, but no Supabase project is linked. " +
          "Open Connect backend, link your Supabase project, then run the app again.",
        );
      }
      const specId = await saveAppSpec(
        admin,
        projectId,
        userId,
        spec,
        String(spec.language ?? "en"),
      );
      await updateRun(admin, runId, {
        spec_id: specId,
        status: "generating",
        stage: "generate",
        generation_step: 0,
      });
      await createPlanSteps(admin, projectId, runId, generationPlan(spec));

      if (cloudLink) {
        const cloud = await provisionCloudRuntime(admin, cloudLink, spec);
        const workspace = await loadProjectFiles(admin, projectId);
        seedBaseFiles(workspace);
        ensureDesignSystem(workspace);
        applyCloudBase(workspace, cloud, spec);
        await saveProjectFiles(admin, projectId, userId, workspace);
      }

      await addChatMessage(admin, {
        projectId,
        userId,
        role: "user",
        content: prompt,
        metadata: { runId },
      });
      await addChatMessage(admin, {
        projectId,
        userId,
        role: "assistant",
        content:
          `Native app spec ready: ${spec.appName} — ${spec.screens.length} screens. ` +
          "Generating the Flutter app…",
        metadata: { runId, spec },
      });

      const pat = Deno.env.get("GITHUB_BUILD_PAT");
      const repo = normalizeBuildRepo(Deno.env.get("GITHUB_BUILD_REPO"));
      const workflow = Deno.env.get("GITHUB_NATIVE_GENERATE_WORKFLOW")?.trim() ||
        "native-generate.yml";
      const ref = Deno.env.get("GITHUB_BUILD_REF")?.trim() || "main";
      if (!pat || !repo || !internalSecret) {
        throw new Error("Native worker is not configured");
      }

      const dispatch = await fetch(
        `https://api.github.com/repos/${repo}/actions/workflows/${encodeURIComponent(workflow)}/dispatches`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${pat}`,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ref,
            inputs: {
              run_id: runId,
              project_id: projectId,
              user_id: userId,
              agent_url: `${supabaseUrl}/functions/v1/native-agent`,
            },
          }),
        },
      );

      if (!dispatch.ok) {
        const detail = `GitHub worker dispatch failed (${dispatch.status}): ${
          (await dispatch.text()).slice(0, 300)
        }`;
        await failRun(admin, runId, detail);
        await addChatMessage(admin, {
          projectId,
          userId,
          role: "assistant",
          content: `Native generation could not start: ${detail}`,
          metadata: { runId },
        }).catch(() => {});
        return jsonResponse({ error: detail }, 502);
      }

      return jsonResponse({
        runId,
        spec,
        status: "generating",
        background: true,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await failRun(admin, runId, message).catch(() => {});
      return jsonResponse({ error: "generation_failed", message }, 500);
    }
  }

  // ── Repair SSE ────────────────────────────────────────────────────────
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      const ping = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          // Stream already closed.
        }
      }, 15000);

      try {
        send({ type: "start", runId, mode: "repair" });

        let spec = body.spec;
        if (!spec) {
          send({ type: "spec-start" });
          spec = await compileSpec(prompt, { language: body.language });
          send({ type: "spec", spec });
        }

        const specId = await saveAppSpec(
          admin,
          projectId,
          userId,
          spec,
          String(spec.language ?? "en"),
        );
        await updateRun(admin, runId, {
          spec_id: specId,
          status: "generating",
          stage: "repair",
        });
        const repairLink = await loadCloudLink(admin, projectId, userId);
        const repairCloud = repairLink && isCloudSpec(spec)
          ? cloudPromptContext(buildCloudRuntime(repairLink, spec))
          : undefined;

        for await (
          const event of runNativeAgent({
            admin,
            projectId,
            userId,
            runId,
            attempt: Number(body.spec?.attempt ?? 1),
            mode: "repair",
            prompt,
            spec,
            errors: body.errors,
            cloud: repairCloud,
          })
        ) {
          send(event);
        }

        send({ type: "finish", ok: true, runId });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error("native-agent repair error", message);
        await failRun(admin, runId, message).catch(() => {});
        send({ type: "error", message });
      } finally {
        clearInterval(ping);
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      ...NATIVE_CORS,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}));
