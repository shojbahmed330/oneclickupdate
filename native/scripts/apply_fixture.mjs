// Applies a fixture directory onto a Flutter base copy.
// Usage: node native/scripts/apply_fixture.mjs <fixtureDir> <targetDir>

import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const ALLOWED = [
  /^lib\//,
  /^assets\//,
  /^test\//,
  /^pubspec\.yaml$/,
  /^analysis_options\.yaml$/,
];

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(full));
    else files.push(full);
  }
  return files;
}

const [, , fixtureDir, targetDir] = process.argv;
if (!fixtureDir || !targetDir) {
  console.error("usage: node apply_fixture.mjs <fixtureDir> <targetDir>");
  process.exit(2);
}

const sourceRoot = path.resolve(fixtureDir, "files");
const targetRoot = path.resolve(targetDir);
const files = await walk(sourceRoot);
let written = 0;

for (const file of files) {
  const relative = path.relative(sourceRoot, file).split(path.sep).join("/");
  const safe = path.posix.normalize(relative);
  if (safe.startsWith("../") || !ALLOWED.some((pattern) => pattern.test(safe))) {
    console.error(`path outside the allowlist: ${relative}`);
    process.exit(1);
  }
  const destination = path.join(targetRoot, ...safe.split("/"));
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, await readFile(file), "utf8");
  written += 1;
}

console.log(`applied ${written} file(s) to ${targetRoot}`);
