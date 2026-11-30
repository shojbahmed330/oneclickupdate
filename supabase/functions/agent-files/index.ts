// Read-only file browser for the Builder "Code" tab.
// Native projects have no Daytona sandbox, so it falls back to project_files.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { wrapSandbox, getSandboxInfo, startSandbox } from "../_shared/daytona.ts";
import { withSentry } from "../_shared/sentry.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MAX_BYTES = 262_144;

async function ensureRunning(id: string) {
  const info = await getSandboxInfo(id);
  if (!info) return;
  const state = (info.state || "").toLowerCase();
  if (state === "stopped" || state === "archived") {
    await startSandbox(id);
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const s = (await getSandboxInfo(id))?.state?.toLowerCase();
      if (s === "started" || s === "running") return;
    }
  }
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function listProjectFiles(supabase: any, projectId: string, prefix: string) {
  const { data } = await supabase
    .from("project_files")
    .select("path")
    .eq("project_id", projectId);
  const base = prefix === "." || prefix === "" ? "" : prefix.replace(/\/+$/, "");
  const items = new Map<string, { name: string; isDir: boolean }>();

  for (const row of data ?? []) {
    const path = String(row.path ?? "");
    if (!path) continue;
    if (base && path !== base && !path.startsWith(`${base}/`)) continue;
    const rest = base ? path.slice(base.length + 1) : path;
    const [head, ...tail] = rest.split("/");
    if (!head) continue;
    if (tail.length > 0) {
      items.set(head, { name: head, isDir: true });
    } else if (!items.has(head)) {
      items.set(head, { name: head, isDir: false });
    }
  }
  return [...items.values()];
}

Deno.serve(withSentry("agent-files", async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const auth = req.headers.get("Authorization") || "";
    const token = auth.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "auth required" }, 401);

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
    const { data: userData } = await supabase.auth.getUser(token);
    if (!userData.user) return json({ error: "invalid token" }, 401);

    const body = await req.json() as {
      projectId: string;
      action: "list" | "read";
      path?: string;
    };
    const { projectId, action, path = "." } = body;
    if (!projectId || !action) return json({ error: "projectId and action required" }, 400);

    const { data: proj } = await supabase
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .maybeSingle();
    if (!proj || proj.user_id !== userData.user.id) return json({ error: "forbidden" }, 403);

    const safe = path.replace(/^\/+/, "").replace(/\.\.+/g, "");
    const { data: ws } = await supabase
      .from("daytona_workspaces")
      .select("workspace_id")
      .eq("project_id", projectId)
      .maybeSingle();

    // Prefer the live sandbox when it has files.
    if (ws?.workspace_id) {
      try {
        await ensureRunning(ws.workspace_id as string);
        const sandbox = await wrapSandbox(ws.workspace_id as string);
        const cwd = "/root/app";
        const full = safe === "." || safe === "" ? cwd : `${cwd}/${safe}`;

        if (action === "list") {
          const items = await sandbox.listDir(full);
          const filtered = items.filter((item: any) =>
            !["node_modules", ".git", "dist", ".next", ".turbo", ".cache"].includes(item.name)
          );
          if (filtered.length > 0) {
            return json({ ok: true, items: filtered, path: safe });
          }
        } else if (action === "read") {
          const content = await sandbox.readFile(`${cwd}/${safe}`);
          const truncated = content.length > MAX_BYTES;
          return json({
            ok: true,
            path: safe,
            content: truncated ? content.slice(0, MAX_BYTES) : content,
            truncated,
          });
        }
      } catch {
        // Fall through to the database snapshot.
      }
    }

    // Native project snapshot.
    if (action === "list") {
      const items = await listProjectFiles(supabase, projectId, safe);
      return json({ ok: true, items, path: safe, empty: items.length === 0 });
    }

    if (action === "read") {
      if (!safe) return json({ error: "path required" }, 400);
      const { data } = await supabase
        .from("project_files")
        .select("content")
        .eq("project_id", projectId)
        .eq("path", safe)
        .maybeSingle();
      if (!data) return json({ error: "file not found" }, 404);
      const content = String(data.content ?? "");
      const truncated = content.length > MAX_BYTES;
      return json({
        ok: true,
        path: safe,
        content: truncated ? content.slice(0, MAX_BYTES) : content,
        truncated,
      });
    }

    return json({ error: "unknown action" }, 400);
  } catch (err) {
    return json({ error: String((err as Error).message || err) }, 500);
  }
}));
