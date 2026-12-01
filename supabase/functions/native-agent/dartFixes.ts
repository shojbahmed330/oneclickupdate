// Deterministic repairs for generated Dart. These cover known model mistakes
// that cost a full build/repair cycle: Drift API names, bilingual column
// aliases, Flutter/Drift Notification collisions and stale demo seed data.

import type { Workspace } from "./tools/fs.ts";

const ALIASES: Array<[RegExp, string]> = [
  [/\btitleEn\b/g, "title"],
  [/\bcontentEn\b/g, "content"],
  [/\bdescriptionEn\b/g, "description"],
  [/\bbodyEn\b/g, "body"],
  [/\bpromptEn\b/g, "prompt"],
  [/\bexplanationEn\b/g, "explanation"],
];

/** Fix one generated Dart file. */
export function fixDartSource(content: string): string {
  let next = content;
  next = next.replace(
    /OrderingTerm\(\s*asc:\s*([^)]+)\)/g,
    "OrderingTerm.asc($1)",
  );
  next = next.replace(
    /OrderingTerm\(\s*desc:\s*([^)]+)\)/g,
    "OrderingTerm.desc($1)",
  );
  for (const [pattern, replacement] of ALIASES) {
    next = next.replace(pattern, replacement);
  }
  // Local-first apps have no user id column; these filters are unnecessary.
  next = next.replace(/\.userId\.equals\([^)]*\)/g, ".id.isNotNull()");
  // Nullable Bangla titles fall back to the base title.
  next = next.replace(
    /\?\s*(\w+)\.titleBn\s*:/g,
    "? ($1.titleBn ?? $1.title) :",
  );
  // Model combined a column comparison with an unsupported helper.
  next = next.replace(
    /t\.courseId\.equals\(lesson\.courseId\)\s*&\s*t\.orderIndex\.isBiggerThanValue\(lesson\.orderIndex\)/g,
    "t.courseId.equals(lesson.courseId)",
  );
  if (
    next.includes("local_db.dart") &&
    next.includes("package:flutter/material.dart") &&
    /\bNotification\b/.test(next) &&
    !next.includes("hide Notification")
  ) {
    next = next.replace(
      "import 'package:flutter/material.dart';",
      "import 'package:flutter/material.dart' hide Notification;",
    );
  }
  return next;
}

/** Fix every generated feature file and the seed file, never the DS base. */
export function fixDartWorkspace(workspace: Workspace): string[] {
  const changed: string[] = [];
  for (const [path, content] of workspace) {
    if (!path.startsWith("lib/")) continue;
    if (path.startsWith("lib/design_system/")) continue;
    if (path.endsWith(".g.dart")) continue;

    // Drift exports a Column class; widget imports must hide it, but the
    // schema file itself needs Drift's Column type.
    let next = content;
    const isSchema = path === "lib/core/storage/local_db.dart" ||
      next.includes("extends Table");
    if (isSchema) {
      next = next.replace(
        /import 'package:drift\/drift\.dart' hide Column;/g,
        "import 'package:drift/drift.dart';",
      );
    } else if (
      next.includes("package:drift/drift.dart") &&
      !next.includes("drift.dart' hide Column")
    ) {
      next = next.replace(
        /import 'package:drift\/drift\.dart';/g,
        "import 'package:drift/drift.dart' hide Column;",
      );
    }

    if (
      path.startsWith("lib/features/") ||
      path === "lib/core/storage/seed_data.dart"
    ) {
      next = fixDartSource(next);
    }

    if (next !== content) {
      workspace.set(path, next);
      changed.push(path);
    }
  }
  return changed;
}

/** Drift names the Quizzes data class "Quizze"; screens use "Quiz". */
export function fixLocalDbSchema(content: string): string {
  let next = content.replace(
    /import 'package:drift\/drift\.dart' hide Column;/g,
    "import 'package:drift/drift.dart';",
  );
  if (!next.includes("@DataClassName('Quiz')")) {
    next = next.replace(
      /(^|\n)class\s+Quizzes\s+extends\s+Table/,
      "$1@DataClassName('Quiz')\nclass Quizzes extends Table",
    );
  }
  // Keep the test hook the base ships, even if the model rewrote it as a bool.
  if (next.includes("bool useTestLocalDb")) {
    next = next
      .replace(
        /bool useTestLocalDb\s*=\s*false;/,
        "LocalDb? _testDb;\nvoid useTestLocalDb(LocalDb db) => _testDb = db;",
      )
      .replace(
        /LocalDb get localDb => _instance \?\?= LocalDb\(\);/,
        "LocalDb get localDb => _testDb ?? (_instance ??= LocalDb());",
      );
  }
  return next;
}

/**
 * A regeneration can leave seed_data.dart from an older schema, which then
 * fails to compile. Remove the demo seed hook; the seed mode can regenerate it.
 */
export function removeStaleSeed(workspace: Workspace): string[] {
  const seed = workspace.get("lib/core/storage/seed_data.dart");
  if (!seed) return [];
  workspace.delete("lib/core/storage/seed_data.dart");
  const main = workspace.get("lib/main.dart");
  if (!main) return ["lib/core/storage/seed_data.dart"];

  let next = main
    .replace(/import 'core\/storage\/seed_data\.dart';\n?/g, "")
    .replace(
      /\n  try \{\n    await seedDemoData\(\);\n  \} catch \(error, stack\) \{\n    debugPrint\('Demo seed failed: \$error'\);\n    debugPrintStack\(stackTrace: stack\);\n  \}/g,
      "",
    )
    .replace(/Future<void> main\(\) async \{/g, "void main() {")
    .replace(/\n  WidgetsFlutterBinding\.ensureInitialized\(\);/, "");

  if (!next.includes("seedDemoData")) {
    workspace.set("lib/main.dart", next);
    return ["lib/core/storage/seed_data.dart", "lib/main.dart"];
  }
  return ["lib/core/storage/seed_data.dart"];
}
