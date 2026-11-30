// Tool registry for the native agent. Definitions use the OpenAI function
// schema shape (what OpenRouter expects); execution is a small allowlist.

import type { Workspace } from "./fs.ts";
import {
  deleteFileTool,
  editFileTool,
  listDirTool,
  multiEditTool,
  readFileTool,
  writeFileTool,
} from "./fs.ts";
import {
  loadCheckpoint,
  restoreWorkspace,
  saveCheckpoint,
} from "./checkpoint.ts";
import { checkSecretStatusTool, requestSecretTool } from "./secrets.ts";
import { supabaseSchemaTool, supabaseSqlTool } from "./supabase.ts";
import { flutterValidateTool } from "./flutter.ts";

export type ToolContext = {
  admin: any;
  workspace: Workspace;
  projectId: string;
  userId: string;
  runId: string;
  attempt: number;
};

type ToolDefinition = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "read_file",
      description: "Read a file from the project workspace.",
      parameters: obj({ path: { type: "string" } }, ["path"]),
    },
  },
  {
    type: "function",
    function: {
      name: "list_dir",
      description: "List project files under a path prefix.",
      parameters: obj({ path: { type: "string" } }),
    },
  },
  {
    type: "function",
    function: {
      name: "write_file",
      description:
        "Create or replace a file under lib/features, lib/app, lib/core, lib/l10n or test.",
      parameters: obj({
        path: { type: "string" },
        content: { type: "string" },
      }, ["path", "content"]),
    },
  },
  {
    type: "function",
    function: {
      name: "edit_file",
      description:
        "Replace an exact, unique string in a file. Use replace_all only when every match should change.",
      parameters: obj({
        path: { type: "string" },
        old_string: { type: "string" },
        new_string: { type: "string" },
        replace_all: { type: "boolean" },
      }, ["path", "old_string", "new_string"]),
    },
  },
  {
    type: "function",
    function: {
      name: "multi_edit",
      description: "Apply several exact replacements to one file in order.",
      parameters: obj({
        path: { type: "string" },
        edits: {
          type: "array",
          items: obj({
            old_string: { type: "string" },
            new_string: { type: "string" },
          }, ["old_string", "new_string"]),
        },
      }, ["path", "edits"]),
    },
  },
  {
    type: "function",
    function: {
      name: "delete_file",
      description: "Delete a generated file. The app shell cannot be deleted.",
      parameters: obj({ path: { type: "string" } }, ["path"]),
    },
  },
  {
    type: "function",
    function: {
      name: "checkpoint",
      description: "Snapshot the workspace before a risky change.",
      parameters: obj({ label: { type: "string" } }),
    },
  },
  {
    type: "function",
    function: {
      name: "rollback",
      description: "Restore the workspace from a checkpoint (latest by default).",
      parameters: obj({ checkpoint_id: { type: "string" } }),
    },
  },
  {
    type: "function",
    function: {
      name: "request_secret",
      description:
        "Ask the user for an API key. Never write the value; only its UPPER_SNAKE name.",
      parameters: obj({
        name: { type: "string" },
        label: { type: "string" },
        why_needed: { type: "string" },
      }, ["name", "why_needed"]),
    },
  },
  {
    type: "function",
    function: {
      name: "check_secret_status",
      description: "Check whether the user has provided a requested secret.",
      parameters: obj({ name: { type: "string" } }, ["name"]),
    },
  },
  {
    type: "function",
    function: {
      name: "update_pubspec",
      description: "Add an allowlisted dependency (disabled in v1).",
      parameters: obj({ dependencies: { type: "object" } }),
    },
  },
  {
    type: "function",
    function: {
      name: "supabase_schema",
      description: "Inspect the project's cloud schema (disabled in v1).",
      parameters: obj({}),
    },
  },
  {
    type: "function",
    function: {
      name: "supabase_sql",
      description: "Run SQL against the project's cloud database (disabled in v1).",
      parameters: obj({ sql: { type: "string" } }, ["sql"]),
    },
  },
  {
    type: "function",
    function: {
      name: "flutter_analyze",
      description: "Run static analysis. In v1 validation runs in the cloud build.",
      parameters: obj({}),
    },
  },
  {
    type: "function",
    function: {
      name: "done_native",
      description:
        "Finish the run. Call only after every file is written and the app is complete.",
      parameters: obj({ summary: { type: "string" } }, ["summary"]),
    },
  },
];

export const TOOL_NAMES = TOOL_DEFINITIONS.map((tool) => tool.function.name);

export async function executeTool(
  name: string,
  input: Record<string, any>,
  ctx: ToolContext,
): Promise<Record<string, unknown>> {
  switch (name) {
    case "read_file":
      return readFileTool(ctx.workspace, input as { path: string });
    case "list_dir":
      return listDirTool(ctx.workspace, input as { path?: string });
    case "write_file":
      return writeFileTool(ctx.workspace, input as { path: string; content: string });
    case "edit_file":
      return editFileTool(ctx.workspace, input as any);
    case "multi_edit":
      return multiEditTool(ctx.workspace, input as any);
    case "delete_file":
      return deleteFileTool(ctx.workspace, input as { path: string });
    case "checkpoint": {
      const id = await saveCheckpoint(ctx.admin, ctx, ctx.workspace);
      return { checkpoint_id: id, label: input.label ?? "" };
    }
    case "rollback": {
      const checkpoint = await loadCheckpoint(
        ctx.admin,
        { runId: ctx.runId },
        input.checkpoint_id ?? null,
      );
      restoreWorkspace(ctx.workspace, checkpoint.files);
      return {
        checkpoint_id: checkpoint.id,
        files: Object.keys(checkpoint.files).length,
      };
    }
    case "request_secret":
      return requestSecretTool(ctx.admin, ctx, input as any);
    case "check_secret_status":
      return checkSecretStatusTool(ctx.admin, ctx, input as any);
    case "update_pubspec":
      return {
        enabled: false,
        message:
          "Dependencies are pinned in v1. Build the app with drift, go_router, flutter_riverpod and flutter_localizations only.",
      };
    case "supabase_schema":
      return supabaseSchemaTool();
    case "supabase_sql":
      return supabaseSqlTool();
    case "flutter_analyze":
      return flutterValidateTool();
    case "done_native":
      return { done: true, summary: String(input.summary ?? "") };
    default:
      throw new Error(`unknown tool: ${name}`);
  }
}
