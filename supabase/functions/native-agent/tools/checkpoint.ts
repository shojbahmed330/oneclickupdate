// Checkpoint/rollback for native runs. DB rows keep an audit trail; the pure
// snapshot helpers are unit-tested without Supabase.

import type { Workspace } from "./fs.ts";

export type WorkspaceSnapshot = Record<string, string>;

export function snapshotWorkspace(workspace: Workspace): WorkspaceSnapshot {
  return Object.fromEntries(workspace.entries());
}

export function restoreWorkspace(
  workspace: Workspace,
  snapshot: WorkspaceSnapshot,
): void {
  workspace.clear();
  for (const [path, content] of Object.entries(snapshot)) {
    workspace.set(path, content);
  }
}

export async function saveCheckpoint(
  admin: any,
  ctx: { runId: string; projectId: string; userId: string; attempt?: number },
  workspace: Workspace,
): Promise<string> {
  const { data, error } = await admin
    .from("native_checkpoints")
    .insert({
      run_id: ctx.runId,
      project_id: ctx.projectId,
      user_id: ctx.userId,
      attempt: ctx.attempt ?? 0,
      files: snapshotWorkspace(workspace),
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`checkpoint failed: ${error?.message}`);
  return data.id as string;
}

export async function loadCheckpoint(
  admin: any,
  ctx: { runId: string },
  checkpointId?: string | null,
): Promise<{ id: string; files: WorkspaceSnapshot }> {
  let query = admin
    .from("native_checkpoints")
    .select("id, files")
    .eq("run_id", ctx.runId)
    .order("created_at", { ascending: false })
    .limit(1);

  if (checkpointId) {
    query = admin
      .from("native_checkpoints")
      .select("id, files")
      .eq("run_id", ctx.runId)
      .eq("id", checkpointId)
      .limit(1);
  }

  const { data, error } = await query;
  if (error) throw new Error(`checkpoint lookup failed: ${error.message}`);
  const row = data?.[0];
  if (!row) throw new Error("No checkpoint found for this run");
  return { id: row.id, files: (row.files ?? {}) as WorkspaceSnapshot };
}
