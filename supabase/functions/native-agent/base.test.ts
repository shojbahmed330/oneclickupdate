import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { NATIVE_BASE_FILES } from "../_shared/nativeBase.ts";
import { buildFlutterSystemPrompt } from "./prompts/flutter.ts";
import { ensureDesignSystem } from "./persist.ts";
import type { Workspace } from "./tools/fs.ts";

Deno.test("the pinned base ships the design system", () => {
  const required = [
    "lib/design_system/app_tokens.dart",
    "lib/design_system/app_theme.dart",
    "lib/design_system/design_system.dart",
    "lib/design_system/components/app_scaffold.dart",
    "lib/design_system/components/app_button.dart",
    "lib/design_system/components/app_text_field.dart",
    "lib/design_system/components/app_card.dart",
    "lib/design_system/components/app_section_header.dart",
    "lib/design_system/components/app_empty_state.dart",
    "lib/design_system/components/app_error_state.dart",
    "lib/design_system/components/app_loading.dart",
    "lib/design_system/components/app_badge.dart",
    "lib/design_system/components/app_list_tile.dart",
    "lib/design_system/components/app_image_placeholder.dart",
    "lib/design_system/domain/commerce/product_card.dart",
    "lib/design_system/domain/learning/course_card.dart",
    "lib/design_system/domain/booking/slot_tile.dart",
    "lib/design_system/domain/finance/transaction_tile.dart",
    "lib/design_system/domain/saas/metric_card.dart",
  ];

  for (const path of required) {
    assertEquals(path in NATIVE_BASE_FILES, true, `${path} is missing`);
  }
  assertEquals(
    NATIVE_BASE_FILES["lib/app/theme.dart"].includes(
      "design_system/app_theme.dart",
    ),
    true,
  );
});

Deno.test("the pinned pubspec bundles the Noto fonts", () => {
  const pubspec = NATIVE_BASE_FILES["pubspec.yaml"];
  assertEquals(pubspec.includes("NotoSans-Variable.ttf"), true);
  assertEquals(pubspec.includes("NotoSansBengali-Variable.ttf"), true);
  assertEquals(pubspec.includes("family: NotoSans"), true);
  assertEquals(pubspec.includes("family: NotoSansBengali"), true);
});

Deno.test("an old project is upgraded without touching its screens", () => {
  const home = "class HomeScreen { const HomeScreen(); }\n";
  const workspace: Workspace = new Map([
    [
      "lib/app/theme.dart",
      "import 'package:flutter/material.dart';\n" +
      "const Color kSeedColor = Color(0xFF112233);\n" +
      "ThemeData buildLightTheme() => ThemeData();\n",
    ],
    [
      "pubspec.yaml",
      "name: oneclick_app\n\nflutter:\n  uses-material-design: true\n",
    ],
    ["lib/features/home/home_screen.dart", home],
  ]);

  assertEquals(ensureDesignSystem(workspace), true);

  assertEquals(workspace.get("lib/design_system/design_system.dart") !== undefined, true);
  assertEquals(
    workspace.get("lib/app/theme.dart")?.includes("design_system/app_theme.dart"),
    true,
  );
  assertEquals(
    workspace.get("lib/app/theme.dart")?.includes("0xFF112233"),
    true,
  );
  assertEquals(
    workspace.get("pubspec.yaml")?.includes("NotoSansBengali-Variable.ttf"),
    true,
  );
  assertEquals(workspace.get("lib/features/home/home_screen.dart"), home);
  assertEquals(ensureDesignSystem(workspace), false);
});

Deno.test("stale design-system files are refreshed from the base", () => {
  const workspace: Workspace = new Map([
    ["lib/app/theme.dart", NATIVE_BASE_FILES["lib/app/theme.dart"]],
    ["pubspec.yaml", NATIVE_BASE_FILES["pubspec.yaml"]],
    ["lib/design_system/components/app_nav_bar.dart", "// stale\n"],
  ]);

  assertEquals(ensureDesignSystem(workspace), true);
  assertEquals(
    workspace.get("lib/design_system/components/app_nav_bar.dart"),
    NATIVE_BASE_FILES["lib/design_system/components/app_nav_bar.dart"],
  );
});

Deno.test("the generation prompt requires the design system", () => {
  const prompt = buildFlutterSystemPrompt({
    mode: "generate",
    spec: {
      version: 1,
      appName: "Test",
      packageId: "com.oneclickstudio.test",
      language: "en",
      category: "general",
      description: "",
      theme: { seedColor: "#6750A4", darkMode: false },
      screens: [],
      dataModels: [],
      auth: "none",
      nativeFeatures: [],
      integrations: [],
      build: {
        targetSdk: 35,
        minSdk: 23,
        versionName: "1.0.0",
        versionCode: 1,
      },
    },
    files: ["lib/main.dart"],
  });

  assertEquals(prompt.includes("design_system/design_system.dart"), true);
  assertEquals(prompt.includes("AppScaffold"), true);
  assertEquals(prompt.includes("Never hardcode a colour"), true);
  assertEquals(prompt.includes("screen contract"), true);
});
