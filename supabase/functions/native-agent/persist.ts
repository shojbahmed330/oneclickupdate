// Persistence for native runs: project_files snapshots, app specs, run rows
// and a best-effort credit debit.

import { NATIVE_BASE_FILES } from "../_shared/nativeBase.ts";
import type { Workspace } from "./tools/fs.ts";

const CHUNK = 100;

export async function loadProjectFiles(
  admin: any,
  projectId: string,
): Promise<Workspace> {
  const { data, error } = await admin
    .from("project_files")
    .select("path, content")
    .eq("project_id", projectId);
  if (error) throw new Error(`could not load project files: ${error.message}`);

  const workspace: Workspace = new Map();
  for (const row of data ?? []) {
    workspace.set(String(row.path), String(row.content ?? ""));
  }
  return workspace;
}

/** Seeds the pinned base on the first native run so the agent edits real files. */
export function seedBaseFiles(workspace: Workspace): boolean {
  if (workspace.size > 0) return false;
  for (const [path, content] of Object.entries(NATIVE_BASE_FILES)) {
    workspace.set(path, content);
  }
  return true;
}

const FONT_BLOCK = `  fonts:
    - family: NotoSans
      fonts:
        - asset: assets/fonts/NotoSans-Variable.ttf
    - family: NotoSansBengali
      fonts:
        - asset: assets/fonts/NotoSansBengali-Variable.ttf`;

function upgradedTheme(existing: string): string {
  const seed = existing.match(/kSeedColor\s*=\s*Color\(0x([0-9A-Fa-f]{8})\)/);
  const color = (seed?.[1] ?? "FF6750A4").toUpperCase();
  return `import 'package:flutter/material.dart';

import '../design_system/app_theme.dart';

/// Default seed colour. The spec compiler can regenerate this file with the
/// seed colour chosen for a project.
const Color kSeedColor = Color(0x${color});

ThemeData buildLightTheme() {
  return buildAppTheme(seedColor: kSeedColor, brightness: Brightness.light);
}

ThemeData buildDarkTheme() {
  return buildAppTheme(seedColor: kSeedColor, brightness: Brightness.dark);
}
`;
}

/**
 * Upgrades a project created before the design system existed. It only adds
 * missing base files and patches the theme/pubspec; it never overwrites a
 * generated screen, so existing projects keep working.
 */
export function ensureDesignSystem(workspace: Workspace): boolean {
  if (workspace.size === 0) return false;
  let changed = false;

  for (const [path, content] of Object.entries(NATIVE_BASE_FILES)) {
    if (!path.startsWith("lib/design_system/")) continue;
    if (workspace.get(path) !== content) {
      workspace.set(path, content);
      changed = true;
    }
  }

  if (!workspace.has("lib/core/widgets/app_scaffold.dart")) {
    const scaffold = NATIVE_BASE_FILES["lib/core/widgets/app_scaffold.dart"];
    if (scaffold) {
      workspace.set("lib/core/widgets/app_scaffold.dart", scaffold);
      changed = true;
    }
  }

  const theme = workspace.get("lib/app/theme.dart");
  if (theme && !theme.includes("design_system/app_theme.dart")) {
    workspace.set("lib/app/theme.dart", upgradedTheme(theme));
    changed = true;
  }

  const pubspec = workspace.get("pubspec.yaml");
  if (pubspec && !pubspec.includes("NotoSans-Variable.ttf")) {
    workspace.set(
      "pubspec.yaml",
      `${pubspec.trimEnd()}\n\n  # Studio design-system fonts\n${FONT_BLOCK}\n`,
    );
    changed = true;
  }

  return changed;
}

export async function saveProjectFiles(
  admin: any,
  projectId: string,
  userId: string,
  workspace: Workspace,
): Promise<number> {
  const { data: existing, error: loadError } = await admin
    .from("project_files")
    .select("path")
    .eq("project_id", projectId);
  if (loadError) throw new Error(`could not list project files: ${loadError.message}`);

  const stale = (existing ?? [])
    .map((row: any) => String(row.path))
    .filter((path: string) => !workspace.has(path));
  for (let i = 0; i < stale.length; i += CHUNK) {
    await admin
      .from("project_files")
      .delete()
      .eq("project_id", projectId)
      .in("path", stale.slice(i, i + CHUNK));
  }

  const rows = [...workspace.entries()].map(([path, content]) => ({
    project_id: projectId,
    user_id: userId,
    path,
    content,
  }));
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await admin
      .from("project_files")
      .upsert(rows.slice(i, i + CHUNK), { onConflict: "project_id,path" });
    if (error) throw new Error(`could not save project files: ${error.message}`);
  }
  return rows.length;
}

export async function saveAppSpec(
  admin: any,
  projectId: string,
  userId: string,
  spec: Record<string, unknown>,
  language: string,
): Promise<string> {
  const { data, error } = await admin
    .from("app_specs")
    .upsert({
      project_id: projectId,
      user_id: userId,
      spec,
      language,
      status: "ready",
    }, { onConflict: "project_id" })
    .select("id")
    .single();
  if (error || !data) throw new Error(`could not save app spec: ${error?.message}`);
  return data.id as string;
}

export async function createNativeRun(
  admin: any,
  input: {
    projectId: string;
    userId: string;
    prompt: string;
    model: string;
    specId?: string | null;
    stage?: string;
  },
): Promise<string> {
  const { data, error } = await admin
    .from("native_runs")
    .insert({
      project_id: input.projectId,
      user_id: input.userId,
      spec_id: input.specId ?? null,
      status: "spec",
      stage: input.stage ?? "spec",
      attempt: 1,
      max_attempts: 10,
      prompt: input.prompt.slice(0, 8000),
      model: input.model,
      started_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`could not create native run: ${error?.message}`);
  return data.id as string;
}

export async function updateRun(
  admin: any,
  runId: string,
  patch: Record<string, unknown>,
): Promise<void> {
  await admin.from("native_runs").update(patch).eq("id", runId);
}

export async function failRun(
  admin: any,
  runId: string,
  message: string,
): Promise<void> {
  await updateRun(admin, runId, {
    status: "failed",
    error: [{ stage: "generating", message }],
    finished_at: new Date().toISOString(),
  });
}

/** Best-effort chat bridge so the Studio shows what the native run is doing. */
export async function addChatMessage(
  admin: any,
  input: {
    projectId: string;
    userId: string;
    role: "user" | "assistant";
    content: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await admin.from("chat_messages").insert({
    project_id: input.projectId,
    user_id: input.userId,
    role: input.role,
    content: input.content.slice(0, 20000),
    mode: "generate",
    metadata: { source: "native", ...(input.metadata ?? {}) },
  });
  if (error) console.warn("chat message insert skipped:", error.message);
}

/** Best-effort debit; never blocks a run on a missing credits row. */
export async function chargeRun(admin: any, userId: string): Promise<void> {  try {
    const { data } = await admin
      .from("user_credits")
      .select("balance")
      .eq("user_id", userId)
      .maybeSingle();
    const balance = Number(data?.balance ?? 0);
    if (balance <= 0) return;
    await admin
      .from("user_credits")
      .update({ balance: balance - 1, updated_at: new Date().toISOString() })
      .eq("user_id", userId);
  } catch (error) {
    console.warn("credit debit skipped", error);
  }
}
