// Regenerates supabase/functions/_shared/nativeBase.ts from the pinned base.
// Run from the repo root: node native/scripts/snapshot_base.mjs

import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve("native/flutter_base");
const output = path.resolve("supabase/functions/_shared/nativeBase.ts");

async function walk(dir) {
  const entries = await readdir(path.join(root, dir), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...await walk(rel));
    } else if (
      entry.name.endsWith(".dart") ||
      entry.name === "pubspec.yaml" ||
      entry.name === "analysis_options.yaml"
    ) {
      files.push(rel);
    }
  }
  return files;
}

const libFiles = await walk("lib");
const extra = ["pubspec.yaml", "analysis_options.yaml"];
const all = [...libFiles, ...extra]
  .filter((file) => !file.endsWith(".g.dart"))
  .sort();

const entries = [];
for (const file of all) {
  const content = await readFile(path.join(root, file), "utf8");
  entries.push(`  ${JSON.stringify(file)}: ${JSON.stringify(content)},`);
}

const generated = `// AUTO-GENERATED from native/flutter_base by native/scripts/snapshot_base.mjs.
// Do not edit by hand; change the base project and re-run the script.

export const NATIVE_BASE_FILES: Record<string, string> = {
${entries.join("\n")}
};
`;

await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, generated, "utf8");
console.log(`wrote ${all.length} files to ${path.relative(process.cwd(), output)}`);
