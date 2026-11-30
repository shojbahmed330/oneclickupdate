// Applies a native-build-files JSON snapshot onto the pinned Flutter base.
//
// Accepted shapes:
//   { "files": { "lib/main.dart": "..." } }
//   { "files": [ { "path": "lib/main.dart", "content": "..." } ] }
//   { "lib/main.dart": "..." }
//
// Usage: node native/scripts/apply_files.mjs <files.json> <targetDir>

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const ALLOWED_PATTERNS = [
  /^lib\//,
  /^assets\//,
  /^test\//,
  /^pubspec\.yaml$/,
  /^analysis_options\.yaml$/,
];

function fail(message) {
  console.error(message);
  process.exit(1);
}

function assertAllowed(relativePath) {
  if (
    typeof relativePath !== "string" ||
    relativePath.length === 0 ||
    relativePath.includes("\\") ||
    relativePath.includes("\0") ||
    path.isAbsolute(relativePath)
  ) {
    fail(`invalid file path: ${JSON.stringify(relativePath)}`);
  }

  const normalized = path.posix.normalize(relativePath);
  if (normalized.startsWith("../") || normalized === "..") {
    fail(`path escapes the project: ${relativePath}`);
  }
  if (!ALLOWED_PATTERNS.some((pattern) => pattern.test(normalized))) {
    fail(`path outside the allowlist: ${relativePath}`);
  }
  return normalized;
}

function normalizePayload(payload) {
  const raw = payload?.files ?? payload;
  if (!raw || typeof raw !== "object") {
    fail("files.json must contain a files object or array");
  }

  if (Array.isArray(raw)) {
    return raw.map((entry) => {
      if (!entry || typeof entry.path !== "string") {
        fail("every files[] entry needs a string path");
      }
      return [entry.path, entry.content];
    });
  }
  return Object.entries(raw);
}

const [, , filesJsonPath, targetDir] = process.argv;
if (!filesJsonPath || !targetDir) {
  console.error("usage: node apply_files.mjs <files.json> <targetDir>");
  process.exit(2);
}

const payload = JSON.parse(await readFile(filesJsonPath, "utf8"));
const entries = normalizePayload(payload);
const root = path.resolve(targetDir);

let written = 0;
for (const [relativePath, content] of entries) {
  const safePath = assertAllowed(relativePath);
  if (typeof content !== "string") {
    fail(`content for ${safePath} must be a string`);
  }
  const destination = path.join(root, ...safePath.split("/"));
  if (!destination.startsWith(root + path.sep)) {
    fail(`path escapes the project: ${relativePath}`);
  }
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, content, "utf8");
  written += 1;
}

console.log(`applied ${written} file(s) to ${root}`);
