// Deterministic navigation repairs. Generated screens sometimes build detail
// links as `/product-detail?id=x` while the router declares `/product-detail/:id`.
// Normalise those links to path parameters; no model call.

import type { Workspace } from "./tools/fs.ts";

export function fixDetailRouteParams(workspace: Workspace): string[] {
  const changed: string[] = [];
  for (const [path, content] of workspace) {
    if (!path.startsWith("lib/features/") || !path.endsWith(".dart")) continue;
    let next = content
      .replace(
        /\/product-detail\?id=\$\{([^}]+)\}/g,
        (_match, expr) => `/product-detail/\${${expr}}`,
      )
      .replace(
        /\/order-detail\?id=\$\{([^}]+)\}/g,
        (_match, expr) => `/order-detail/\${${expr}}`,
      );
    if (next !== content) {
      workspace.set(path, next);
      changed.push(path);
    }
  }
  return changed;
}
