import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import type { AppSpec } from "../_shared/nativeTypes.ts";
import { NATIVE_BASE_FILES } from "../_shared/nativeBase.ts";
import { validateNativeProject } from "./qa.ts";
import {
  applyCloudBase,
  buildCloudRuntime,
  CLOUD_AUTH_PATH,
  CLOUD_CONFIG_PATH,
  CLOUD_STORE_PATH,
  isCloudMigrationPrompt,
  isCloudSpec,
  normalizeCloudSpec,
} from "./supabaseCloud.ts";
import type { Workspace } from "./tools/fs.ts";

function spec(): AppSpec {
  return {
    version: 1,
    appName: "Shop",
    packageId: "com.oneclickstudio.shop",
    language: "en",
    category: "commerce",
    description: "",
    theme: { seedColor: "#6750A4", darkMode: false },
    screens: [
      {
        key: "login",
        label: "Login",
        purpose: "Sign in",
        route: "/login",
        components: [],
        data: [],
        sections: [],
        states: [],
        actions: [],
        navigation: [],
        tests: [],
      },
      {
        key: "home",
        label: "Home",
        purpose: "Browse",
        route: "/",
        components: [],
        data: ["orders"],
        sections: [],
        states: [],
        actions: [],
        navigation: [],
        tests: [],
      },
    ],
    dataModels: [
      {
        name: "orders",
        storage: "local",
        fields: [
          { name: "total", type: "number", required: true },
          { name: "status", type: "text", required: true },
        ],
      },
    ],
    auth: "none",
    nativeFeatures: [],
    integrations: [],
    build: {
      targetSdk: 35,
      minSdk: 23,
      versionName: "1.0.0",
      versionCode: 1,
    },
  };
}

const PUBSPEC = `dependencies:
  flutter:
    sdk: flutter
  drift: ^2.35.4
  drift_flutter: ^0.3.1

dev_dependencies:
  flutter_test:
    sdk: flutter
`;

const MAIN = `import 'package:flutter/material.dart';

import 'app/app.dart';
import 'core/errors.dart';

void main() {
  installErrorHandlers();
  runApp(const OneClickApp());
}
`;

Deno.test("an auth screen upgrades the spec to cloud auth and storage", () => {
  const next = normalizeCloudSpec(spec());
  assertEquals(next.auth, "supabase");
  assertEquals(next.dataModels[0].storage, "supabase");
  assertEquals(isCloudSpec(next), true);
});

Deno.test("a local-only spec stays local", () => {
  const local = spec();
  local.screens = local.screens.filter((screen) => screen.key !== "login");
  const next = normalizeCloudSpec(local);
  assertEquals(next.auth, "none");
  assertEquals(next.dataModels[0].storage, "local");
  assertEquals(isCloudSpec(next), false);
});

Deno.test("chat commands that ask for the backend are detected", () => {
  assertEquals(isCloudMigrationPrompt("Use Supabase for login and all data"), true);
  assertEquals(isCloudMigrationPrompt("Create all tables and RLS in my backend"), true);
  assertEquals(isCloudMigrationPrompt("সব টেবিল ও ডাটাবেস তৈরি করো"), true);
  assertEquals(isCloudMigrationPrompt("Change the theme to navy blue"), false);
  assertEquals(isCloudMigrationPrompt("Add a wishlist screen"), false);
});

Deno.test("cloud base writes auth, store, config and main", () => {
  const cloud = buildCloudRuntime({
    projectId: "8a99562e-f6d8-4afd-bf3a-d4c6b965755c",
    userId: "23d54b47-4cc1-41db-a886-077559083cd4",
    projectRef: "ewbyivvbdthwqxijvwwi",
    apiUrl: "https://ewbyivvbdthwqxijvwwi.supabase.co",
    anonKey: "public-anon-key",
  }, normalizeCloudSpec(spec()));
  const workspace: Workspace = new Map([
    ["pubspec.yaml", PUBSPEC],
    ["lib/main.dart", MAIN],
  ]);

  const changed = applyCloudBase(workspace, cloud, normalizeCloudSpec(spec()));

  assertEquals(changed.includes(CLOUD_CONFIG_PATH), true);
  assertEquals(changed.includes(CLOUD_AUTH_PATH), true);
  assertEquals(changed.includes(CLOUD_STORE_PATH), true);
  assertEquals(workspace.get(CLOUD_CONFIG_PATH)?.includes("cloudTables"), true);
  assertEquals(workspace.get(CLOUD_CONFIG_PATH)?.includes("'orders': 'app_8a99562e_orders'"), true);
  assertEquals(workspace.get(CLOUD_AUTH_PATH)?.includes("class CloudAuth"), true);
  assertEquals(workspace.get(CLOUD_STORE_PATH)?.includes("class CloudStore"), true);
  assertEquals(workspace.get("lib/main.dart")?.includes("Supabase.initialize"), true);
  assertEquals(workspace.get("pubspec.yaml")?.includes("supabase_flutter: ^2.18.0"), true);
  assertEquals(workspace.get(CLOUD_CONFIG_PATH)?.includes("service_role"), false);
  assertEquals(workspace.get(CLOUD_STORE_PATH)?.includes("user_id"), true);
});

Deno.test("applying the same cloud base twice is idempotent", () => {
  const cloud = buildCloudRuntime({
    projectId: "8a99562e-f6d8-4afd-bf3a-d4c6b965755c",
    userId: "23d54b47-4cc1-41db-a886-077559083cd4",
    projectRef: "ewbyivvbdthwqxijvwwi",
    apiUrl: "https://ewbyivvbdthwqxijvwwi.supabase.co",
    anonKey: "public-anon-key",
  }, normalizeCloudSpec(spec()));
  const workspace: Workspace = new Map([
    ["pubspec.yaml", PUBSPEC],
    ["lib/main.dart", MAIN],
  ]);
  applyCloudBase(workspace, cloud, normalizeCloudSpec(spec()));
  const second = applyCloudBase(workspace, cloud, normalizeCloudSpec(spec()));
  assertEquals(second, []);
});

Deno.test("the public anon key in cloud_config does not fail the QA secret scan", () => {
  const cloud = buildCloudRuntime({
    projectId: "8a99562e-f6d8-4afd-bf3a-d4c6b965755c",
    userId: "23d54b47-4cc1-41db-a886-077559083cd4",
    projectRef: "ewbyivvbdthwqxijvwwi",
    apiUrl: "https://ewbyivvbdthwqxijvwwi.supabase.co",
    anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.public-anon-key",
  }, normalizeCloudSpec(spec()));
  const workspace: Workspace = new Map(
    Object.entries(NATIVE_BASE_FILES) as Array<[string, string]>,
  );
  applyCloudBase(workspace, cloud, normalizeCloudSpec(spec()));
  const qa = validateNativeProject(workspace);
  assertEquals(
    qa.issues.some((issue) => issue.code === "hardcoded_secret"),
    false,
  );
});
