import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";

import type { AppSpec } from "../_shared/nativeTypes.ts";
import { buildSupabaseMigration, tablesFromSpec } from "./supabaseSchema.ts";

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
