import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";

import type { AppSpec } from "../_shared/nativeTypes.ts";
import {
  buildCloudSchemaSql,
  buildSupabaseMigration,
  cloudProfilesTable,
  cloudTablePrefix,
  cloudTablesFromSpec,
  tablesFromSpec,
} from "./supabaseSchema.ts";

function spec(): AppSpec {
  return {
    version: 1,
    appName: "Shop",
    packageId: "com.oneclickstudio.shop",
    language: "en",
    category: "commerce",
    description: "",
    theme: { seedColor: "#6750A4", darkMode: false },
    screens: [],
    dataModels: [
      {
        name: "orders",
        storage: "supabase",
        fields: [
          { name: "total", type: "number", required: true },
          { name: "status", type: "text", required: true },
          { name: "note", type: "text", required: false },
          { name: "id", type: "uuid", required: true },
        ],
      },
      {
        name: "cart_items",
        storage: "local",
        fields: [
          { name: "quantity", type: "integer", required: true },
          { name: "product_id", type: "uuid", required: true },
        ],
      },
    ],
    auth: "supabase",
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

Deno.test("tables are derived from spec data models", () => {
  const tables = tablesFromSpec(spec());
  assertEquals(tables.map((table) => table.name), ["orders", "cart_items"]);
  assertEquals(tables[0].columns.map((column) => column.name), [
    "total",
    "status",
    "note",
  ]);
  assertEquals(tables[0].columns[0].type, "numeric");
});

Deno.test("migration creates profiles, tables and owner RLS", () => {
  const sql = buildSupabaseMigration(spec());

  assertEquals(sql.includes("create table if not exists public.profiles"), true);
  assertEquals(sql.includes("create table if not exists public.\"orders\""), true);
  assertEquals(sql.includes("create table if not exists public.\"cart_items\""), true);
  assertEquals(sql.includes("alter table public.\"orders\" enable row level security"), true);
  assertEquals(sql.includes('create policy "orders_select_own"'), true);
  assertEquals(sql.includes('create policy "orders_insert_own"'), true);
  assertEquals(sql.includes('create policy "orders_update_own"'), true);
  assertEquals(sql.includes('create policy "orders_delete_own"'), true);
  assertEquals(sql.includes("auth.uid() = user_id"), true);
  assertEquals(sql.includes("on_auth_user_created"), true);
  assertEquals(sql.includes("avatars"), true);
  assertEquals(sql.includes("service_role"), false);
});

Deno.test("local-only models are still safe to create", () => {
  const sql = buildSupabaseMigration(spec());
  assertEquals(sql.includes('create table if not exists public."cart_items"'), true);
});

Deno.test("unsafe identifiers are rejected", () => {
  const unsafe = spec();
  unsafe.dataModels[0].name = "orders; drop table users";
  assertThrows(() => buildSupabaseMigration(unsafe), Error, "invalid table name");
});

Deno.test("cloud tables use a per-app prefix and skip local models", () => {
  const projectId = "8a99562e-f6d8-4afd-bf3a-d4c6b965755c";
  assertEquals(cloudTablePrefix(projectId), "app_8a99562e_");
  assertEquals(cloudProfilesTable(projectId), "app_8a99562e_profiles");
  const tables = cloudTablesFromSpec(spec(), projectId);
  assertEquals(tables.map((table) => table.table), ["app_8a99562e_orders"]);
  assertEquals(tables[0].model, "orders");
});

Deno.test("cloud schema has RLS, grants and no service role", () => {
  const projectId = "8a99562e-f6d8-4afd-bf3a-d4c6b965755c";
  const sql = buildCloudSchemaSql(spec(), projectId);

  assertEquals(sql.includes('create table if not exists public."app_8a99562e_profiles"'), true);
  assertEquals(sql.includes('create table if not exists public."app_8a99562e_orders"'), true);
  assertEquals(sql.includes('create table if not exists public."app_8a99562e_cart_items"'), false);
  assertEquals(sql.includes("enable row level security"), true);
  assertEquals(sql.includes("grant select, insert, update, delete on table"), true);
  assertEquals(sql.includes("to authenticated"), true);
  assertEquals(sql.includes("auth.uid() = user_id"), true);
  assertEquals(sql.includes("auth.uid() = id"), true);
  assertEquals(sql.includes("service_role"), false);
  assertEquals(sql.includes("create extension"), false);
});

Deno.test("cloud profile ids are unique per app", () => {
  const one = buildCloudSchemaSql(spec(), "11111111-1111-1111-1111-111111111111");
  const two = buildCloudSchemaSql(spec(), "22222222-2222-2222-2222-222222222222");
  assertEquals(one.includes('"app_11111111_profiles"'), true);
  assertEquals(two.includes('"app_22222222_profiles"'), true);
  assertEquals(one.includes('"app_22222222_profiles"'), false);
});

Deno.test("a local password model is never copied to the cloud", () => {
  const cloudSpec = spec();
  cloudSpec.dataModels.push({
    name: "users",
    storage: "supabase",
    fields: [
      { name: "email", type: "text", required: true },
      { name: "password_hash", type: "text", required: true },
    ],
  });
  const tables = cloudTablesFromSpec(cloudSpec, "8a99562e-f6d8-4afd-bf3a-d4c6b965755c");
  assertEquals(tables.some((table) => table.model === "users"), false);
});
