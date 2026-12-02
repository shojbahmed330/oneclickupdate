// File tools for the native agent. The agent edits an in-memory snapshot of
// the project; android/ and pubspec.yaml are owned by the pinned base.

export type Workspace = Map<string, string>;

export class ToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ToolError";
  }
}

const WRITABLE = [
  /^lib\/features\//,
  /^lib\/app\//,
  /^lib\/core\//,
  /^lib\/l10n\//,
  /^test\//,
];

const READ_LIMIT = 20000;
const LIST_LIMIT = 300;
const WRITE_LIMIT = 200000;

export function assertSafePath(path: string): string {
  if (typeof path !== "string" || path.trim().length === 0) {
    throw new ToolError("path is required");
  }
  if (path.includes("\\") || path.includes("\0")) {
    throw new ToolError("path must use forward slashes");
  }
  if (path.startsWith("/") || path.split("/").includes("..")) {
    throw new ToolError("path must stay inside the project");
  }
  if (path.endsWith(".g.dart")) {
    throw new ToolError("generated .g.dart files are produced by build_runner");
  }
  return path;
}

export function assertWritablePath(path: string): string {
  assertSafePath(path);
  if (path === "pubspec.yaml") {
    throw new ToolError("Use update_pubspec; dependencies are allowlisted.");
  }
  if (path.startsWith("lib/core/cloud/")) {
    throw new ToolError("Cloud connector files are generated; do not edit them.");
  }
  if (!WRITABLE.some((pattern) => pattern.test(path))) {
    throw new ToolError(`write_file is not allowed at ${path}`);
  }
  return path;
}

export function readFileTool(
  workspace: Workspace,
  input: { path: string },
): { path: string; content: string; truncated: boolean } {
  const path = assertSafePath(input.path);
  const content = workspace.get(path);
  if (content === undefined) throw new ToolError(`file not found: ${path}`);
  return {
    path,
    content: content.slice(0, READ_LIMIT),
    truncated: content.length > READ_LIMIT,
  };
}

export function listDirTool(
  workspace: Workspace,
  input: { path?: string },
): { path: string; entries: string[] } {
  const prefix = input.path ? assertSafePath(input.path).replace(/\/+$/, "") : "";
  const entries = [...workspace.keys()]
    .filter((path) => !path.endsWith(".g.dart"))
    .filter((path) => prefix === "" || path === prefix || path.startsWith(`${prefix}/`))
    .sort()
    .slice(0, LIST_LIMIT);
  return { path: prefix || "/", entries };
}

export function writeFileTool(
  workspace: Workspace,
  input: { path: string; content: string },
): { path: string; bytes: number } {
  const path = assertWritablePath(input.path);
  if (typeof input.content !== "string") {
    throw new ToolError("content must be a string");
  }
  if (input.content.length > WRITE_LIMIT) {
    throw new ToolError(`content is too large (max ${WRITE_LIMIT} chars)`);
  }
  workspace.set(path, input.content);
  return { path, bytes: input.content.length };
}

function applyEdit(
  content: string,
  edit: { old_string: string; new_string: string },
  replaceAll = false,
): { content: string; replacements: number } {
  if (!edit.old_string) throw new ToolError("old_string must not be empty");
  const parts = content.split(edit.old_string);
  const replacements = parts.length - 1;
  if (replacements === 0) {
    throw new ToolError("old_string was not found in the file");
  }
  if (!replaceAll && replacements > 1) {
    throw new ToolError(
      `old_string matched ${replacements} times; include more context or set replace_all`,
    );
  }
  const next = replaceAll
    ? parts.join(edit.new_string)
    : content.replace(edit.old_string, edit.new_string);
  return { content: next, replacements: replaceAll ? replacements : 1 };
}

export function editFileTool(
  workspace: Workspace,
  input: {
    path: string;
    old_string: string;
    new_string: string;
    replace_all?: boolean;
  },
): { path: string; replacements: number } {
  const path = assertWritablePath(input.path);
  const content = workspace.get(path);
  if (content === undefined) throw new ToolError(`file not found: ${path}`);

  const result = applyEdit(
    content,
    { old_string: input.old_string, new_string: input.new_string },
    Boolean(input.replace_all),
  );
  workspace.set(path, result.content);
  return { path, replacements: result.replacements };
}

export function multiEditTool(
  workspace: Workspace,
  input: {
    path: string;
    edits: Array<{ old_string: string; new_string: string }>;
  },
): { path: string; replacements: number } {
  const path = assertWritablePath(input.path);
  let content = workspace.get(path);
  if (content === undefined) throw new ToolError(`file not found: ${path}`);
  if (!Array.isArray(input.edits) || input.edits.length === 0) {
    throw new ToolError("edits must be a non-empty array");
  }

  let replacements = 0;
  for (const edit of input.edits) {
    const result = applyEdit(content, edit);
    content = result.content;
    replacements += result.replacements;
  }
  workspace.set(path, content);
  return { path, replacements };
}

export function deleteFileTool(
  workspace: Workspace,
  input: { path: string },
): { path: string; deleted: boolean } {
  const path = assertWritablePath(input.path);
  if (!workspace.delete(path)) throw new ToolError(`file not found: ${path}`);
  return { path, deleted: true };
}
