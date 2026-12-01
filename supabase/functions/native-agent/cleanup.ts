// Remove drift imports that leaked into non-data core files and made Flutter's
// Column/Table names ambiguous. Only core files outside storage are touched.

import type { Workspace } from "./tools/fs.ts";

export function fixNoArgRoutes(workspace: Workspace): string[] {
  const noArg = new Set<string>();
  for (const [path, content] of workspace) {
    if (!path.startsWith("lib/features/") || !path.endsWith(".dart")) continue;
    const match = content.match(
      /class\s+(\w+Screen)\s+extends\s+[^{]+\{([\s\S]*?)\n\}/,
    );
    if (!match) continue;
    const [, name, body] = match;
    const ctor =
      body.match(new RegExp(`const\\s+${name}\\(([\\s\\S]*?)\\);`)) ??
      body.match(new RegExp(`${name}\\(([\\s\\S]*?)\\);`));
    if (!ctor) continue;
    const params = ctor[1].trim();
    if (params === "" || /^\{\s*super\.key\s*,?\s*\}$/.test(params)) {
      noArg.add(name);
    }
  }
  if (noArg.size === 0) return [];

  const router = workspace.get("lib/app/router.dart");
  if (!router) return [];
  let next = router;
  for (const name of noArg) {
    next = next.replace(
      new RegExp(`(?:const\\s+)?${name}\\s*\\([^)]*\\)`, "g"),
      `const ${name}()`,
    );
  }
  if (next === router) return [];
  workspace.set("lib/app/router.dart", next);
  return ["lib/app/router.dart"];
}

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
