import {
  assertEquals,
  assertThrows,
} from "https://deno.land/std@0.224.0/assert/mod.ts";

import {
  deleteFileTool,
  editFileTool,
  listDirTool,
  multiEditTool,
  readFileTool,
  ToolError,
  writeFileTool,
} from "./fs.ts";
import { restoreWorkspace, snapshotWorkspace } from "./checkpoint.ts";

const fresh = () => new Map<string, string>([
  ["lib/main.dart", "void main() {}\n"],
  ["lib/features/home/home_screen.dart", "class Home {}\n"],
]);

Deno.test("write_file accepts generated feature paths", () => {
  const workspace = fresh();
  const result = writeFileTool(workspace, {
    path: "lib/features/habits/habits_screen.dart",
    content: "class Habits {}\n",
  });

  assertEquals(result.bytes > 0, true);
  assertEquals(
    workspace.get("lib/features/habits/habits_screen.dart"),
    "class Habits {}\n",
  );
});

Deno.test("write_file blocks android, gradle and pubspec paths", () => {
  const workspace = fresh();
  for (
    const path of [
      "android/app/build.gradle.kts",
      "android/app/src/main/AndroidManifest.xml",
      "pubspec.yaml",
      ".gradle/cache",
      "lib/core/storage/local_db.g.dart",
    ]
  ) {
    assertThrows(
      () => writeFileTool(workspace, { path, content: "x" }),
      ToolError,
    );
  }
});

Deno.test("write_file blocks path traversal", () => {
  const workspace = fresh();
  assertThrows(
    () => writeFileTool(workspace, { path: "lib/features/../../evil.dart", content: "x" }),
    ToolError,
  );
});

Deno.test("write_file blocks connector-generated cloud files", () => {
  const workspace = fresh();
  assertThrows(
    () => writeFileTool(workspace, {
      path: "lib/core/cloud/cloud_config.dart",
      content: "x",
    }),
    ToolError,
    "Cloud connector files",
  );
});

Deno.test("edit_file requires a unique match unless replace_all is set", () => {
  const workspace = fresh();
  workspace.set("lib/app/router.dart", "A\nA\n");

  assertThrows(
    () => editFileTool(workspace, {
      path: "lib/app/router.dart",
      old_string: "A",
      new_string: "B",
    }),
    ToolError,
  );

  editFileTool(workspace, {
    path: "lib/app/router.dart",
    old_string: "A",
    new_string: "B",
    replace_all: true,
  });
  assertEquals(workspace.get("lib/app/router.dart"), "B\nB\n");
});

Deno.test("edit_file fails when the old text is missing", () => {
  const workspace = fresh();
  assertThrows(
    () => editFileTool(workspace, {
      path: "lib/main.dart",
      old_string: "missing",
      new_string: "x",
    }),
    ToolError,
  );
});

Deno.test("multi_edit applies edits in order", () => {
  const workspace = fresh();
  workspace.set("lib/core/i18n.dart", "one two");

  multiEditTool(workspace, {
    path: "lib/core/i18n.dart",
    edits: [
      { old_string: "one", new_string: "1" },
      { old_string: "two", new_string: "2" },
    ],
  });
  assertEquals(workspace.get("lib/core/i18n.dart"), "1 2");
});

Deno.test("read_file reports a truncation flag for long files", () => {
  const workspace = fresh();
  workspace.set("lib/features/big.dart", "x".repeat(30000));

  const result = readFileTool(workspace, { path: "lib/features/big.dart" });
  assertEquals(result.truncated, true);
  assertEquals(result.content.length, 20000);
});

Deno.test("list_dir lists files under a prefix", () => {
  const workspace = fresh();
  const result = listDirTool(workspace, { path: "lib/features" });

  assertEquals(result.entries, ["lib/features/home/home_screen.dart"]);
});

Deno.test("delete_file refuses to remove the app shell", () => {
  const workspace = fresh();
  assertThrows(
    () => deleteFileTool(workspace, { path: "lib/main.dart" }),
    ToolError,
  );
});

Deno.test("checkpoint snapshot and restore round-trip", () => {
  const workspace = fresh();
  const snapshot = snapshotWorkspace(workspace);

  workspace.set("lib/features/home/home_screen.dart", "broken");
  workspace.set("lib/features/new.dart", "new");

  restoreWorkspace(workspace, snapshot);
  assertEquals(workspace.get("lib/features/home/home_screen.dart"), "class Home {}\n");
  assertEquals(workspace.has("lib/features/new.dart"), false);
});
