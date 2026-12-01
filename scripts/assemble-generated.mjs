// Assemble a generated project JSON (downloaded from the Studio) into a local
// Flutter base copy for runtime/golden QA. Usage:
//   node scripts/assemble-generated.mjs <files.json> <target-dir>

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const [, , jsonPath, targetArg] = process.argv;
if (!jsonPath || !targetArg) {
  console.error("usage: node scripts/assemble-generated.mjs <files.json> <target-dir>");
  process.exit(2);
}

const base = resolve("native/flutter_base");
const target = resolve(targetArg);
const data = JSON.parse(readFileSync(jsonPath, "utf8"));
const files = Array.isArray(data.files) ? data.files : [];

const skip = new Set(["build", ".dart_tool", ".git", ".idea", ".flutter-plugins-dependencies"]);
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpSync(base, target, {
  recursive: true,
  filter: (source) => {
    const rel = source.slice(base.length).replace(/^[\\/]/, "").split(/[\\/]/)[0];
    return !skip.has(rel);
  },
});

let written = 0;
for (const row of files) {
  const path = String(row.path ?? "");
  if (!/^(lib|test)\//.test(path) && path !== "pubspec.yaml" && path !== "analysis_options.yaml") {
    throw new Error(`refusing to write ${path}`);
  }
  if (path.includes("..")) throw new Error(`unsafe path ${path}`);
  const full = join(target, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, String(row.content ?? ""), "utf8");
  written++;
}

// The build repo has fonts; a local copy needs the assets directory too.
if (!existsSync(join(target, "assets", "fonts", "NotoSans-Variable.ttf"))) {
  cpSync(join(base, "assets"), join(target, "assets"), { recursive: true });
}

console.log(JSON.stringify({ target, written, projectId: data.projectId ?? null }));
