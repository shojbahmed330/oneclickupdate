import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import {
  fixDartSource,
  fixDartWorkspace,
  fixLocalDbSchema,
  removeStaleSeed,
} from "./dartFixes.ts";
import type { Workspace } from "./tools/fs.ts";

Deno.test("OrderingTerm constructors are rewritten", () => {
  const source =
    "..orderBy([(t) => OrderingTerm(asc: t.id)])\n" +
    "..orderBy([(t) => OrderingTerm(desc: t.score)])\n";

  assertEquals(
    fixDartSource(source),
    "..orderBy([(t) => OrderingTerm.asc(t.id)])\n" +
      "..orderBy([(t) => OrderingTerm.desc(t.score)])\n",
  );
});

Deno.test("bilingual aliases match the base schema", () => {
  const source =
    "final title = course.titleEn;\n" +
    "final body = notification.bodyEn;\n";

  assertEquals(
    fixDartSource(source),
    "final title = course.title;\n" +
      "final body = notification.body;\n",
  );
});

Deno.test("Flutter's Notification is hidden when local_db is used", () => {
  const source =
    "import 'package:flutter/material.dart';\n" +
    "import '../../core/storage/local_db.dart';\n" +
    "Notification? item;\n";

  const fixed = fixDartSource(source);
  assertEquals(fixed.includes("hide Notification"), true);
});

Deno.test("the Quizzes table gets the Quiz data class", () => {
  const source =
    "class Quizzes extends Table {\n  TextColumn get id => text()();\n}\n" +
    "bool useTestLocalDb = false;\n" +
    "LocalDb get localDb => _instance ??= LocalDb();";
  const fixed = fixLocalDbSchema(source);
  assertEquals(fixed.includes("@DataClassName('Quiz')"), true);
  assertEquals(fixed.includes("void useTestLocalDb(LocalDb db)"), true);
  assertEquals(fixed.includes("_testDb ?? (_instance"), true);
  assertEquals(fixLocalDbSchema(fixed), fixed);
});

Deno.test("stale seed data and its main hook are removed", () => {
  const workspace: Workspace = new Map([
    ["lib/core/storage/seed_data.dart", "Future<void> seedDemoData() async {}\n"],
    [
      "lib/main.dart",
      "import 'core/errors.dart';\n" +
        "import 'core/storage/seed_data.dart';\n\n" +
        "Future<void> main() async {\n" +
        "  WidgetsFlutterBinding.ensureInitialized();\n" +
        "  installErrorHandlers();\n" +
        "  try {\n    await seedDemoData();\n" +
        "  } catch (error, stack) {\n" +
        "    debugPrint('Demo seed failed: $error');\n" +
        "    debugPrintStack(stackTrace: stack);\n" +
        "  }\n" +
        "  runApp(const OneClickApp());\n" +
        "}\n",
    ],
  ]);

  const changed = removeStaleSeed(workspace);

  assertEquals(changed.length, 2);
  assertEquals(workspace.has("lib/core/storage/seed_data.dart"), false);
  assertEquals(workspace.get("lib/main.dart")?.includes("seedDemoData"), false);
  assertEquals(workspace.get("lib/main.dart")?.includes("Future<void> main"), false);
});

Deno.test("the schema file keeps Drift's Column type", () => {
  const workspace: Workspace = new Map([
    [
      "lib/core/storage/local_db.dart",
      "import 'package:drift/drift.dart' hide Column;\n" +
        "class AppSettings extends Table { Set<Column> get primaryKey => {}; }\n",
    ],
  ]);

  fixDartWorkspace(workspace);

  assertEquals(
    workspace.get("lib/core/storage/local_db.dart")?.includes(
      "import 'package:drift/drift.dart';",
    ),
    true,
  );
});

Deno.test("workspace fixes skip the design-system base", () => {
  const workspace: Workspace = new Map([
    ["lib/features/home/home_screen.dart", "final t = item.titleEn;\n"],
    ["lib/design_system/app_tokens.dart", "// titleEn stays\n"],
  ]);

  const changed = fixDartWorkspace(workspace);

  assertEquals(changed, ["lib/features/home/home_screen.dart"]);
  assertEquals(workspace.get("lib/design_system/app_tokens.dart"), "// titleEn stays\n");
});
