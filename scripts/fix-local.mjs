// Local QA helper: apply the same deterministic Dart fixes as the generator.
// Usage: node scripts/fix-local.mjs <project-dir>

import { cpSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const baseDs = fileURLToPath(new URL("../native/flutter_base/lib/design_system", import.meta.url));

const target = process.argv[2];
if (!target) {
  console.error("usage: node scripts/fix-local.mjs <project-dir>");
  process.exit(2);
}

cpSync(baseDs, join(target, "lib/design_system"), { recursive: true });

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

let changed = 0;
for (const file of walk(join(target, "lib"))) {
  const rel = relative(target, file).replace(/\\/g, "/");
  if (rel.startsWith("lib/design_system/") || rel.endsWith(".g.dart")) continue;
  if (!rel.startsWith("lib/features/") && rel !== "lib/core/storage/seed_data.dart") {
    continue;
  }
  const before = readFileSync(file, "utf8");
  let next = before
    .replace(/OrderingTerm\(\s*asc:\s*([^)]+)\)/g, "OrderingTerm.asc($1)")
    .replace(/OrderingTerm\(\s*desc:\s*([^)]+)\)/g, "OrderingTerm.desc($1)")
    .replace(/\btitleEn\b/g, "title")
    .replace(/\bcontentEn\b/g, "content")
    .replace(/\bdescriptionEn\b/g, "description")
    .replace(/\bbodyEn\b/g, "body")
    .replace(/\bpromptEn\b/g, "prompt")
    .replace(/\bexplanationEn\b/g, "explanation")
    .replace(/\.userId\.equals\([^)]*\)/g, ".id.isNotNull()")
    .replace(/\?\s*(\w+)\.titleBn\s*:/g, "? ($1.titleBn ?? $1.title) :")
    .replace(
      /t\.courseId\.equals\(lesson\.courseId\)\s*&\s*t\.orderIndex\.isBiggerThanValue\(lesson\.orderIndex\)/g,
      "t.courseId.equals(lesson.courseId)",
    );
  if (next.includes("local_db.dart") && /\bNotification\b/.test(next)) {
    next = next.replace(
      "import 'package:flutter/material.dart';",
      "import 'package:flutter/material.dart' hide Notification;",
    );
  }
  if (next.includes("package:drift/drift.dart'")) {
    next = next.replace(
      /import 'package:drift\/drift\.dart';\n?/,
      "import 'package:drift/drift.dart' hide Column;\n",
    );
  }
  if (next !== before) {
    writeFileSync(file, next, "utf8");
    changed++;
  }
}

const dbPath = join(target, "lib/core/storage/local_db.dart");
const db = readFileSync(dbPath, "utf8");
if (!db.includes("@DataClassName('Quiz')")) {
  writeFileSync(
    dbPath,
    db.replace(
      /(^|\n)class\s+Quizzes\s+extends\s+Table/,
      "$1@DataClassName('Quiz')\nclass Quizzes extends Table",
    ),
    "utf8",
  );
  changed++;
}

console.log(JSON.stringify({ changed }));
