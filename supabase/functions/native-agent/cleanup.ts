// Remove drift imports that leaked into non-data core files and made Flutter's
// Column/Table names ambiguous. Only core files outside storage are touched.

import type { Workspace } from "./tools/fs.ts";

export function removeStrayDriftImports(workspace: Workspace): string[] {
  const changed: string[] = [];
  for (const [path, content] of workspace) {
    if (!path.startsWith("lib/core/") || path.startsWith("lib/core/storage/")) continue;
    if (!content.includes("package:drift/drift.dart")) continue;
    if (content.includes("local_db.dart")) continue;
    if (/\b(Table|QueryExecutor|Value|innerJoin|customSelect)\b/.test(content)) continue;
    const next = content.replace(/^import 'package:drift\/drift\.dart';\n?/m, "");
    if (next !== content) {
      workspace.set(path, next);
      changed.push(path);
    }
  }
  return changed;
}
