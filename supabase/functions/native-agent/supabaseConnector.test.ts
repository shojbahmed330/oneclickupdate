import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import {
  normalizeProjectUrl,
  projectRefFromUrl,
  validateSupabaseConnection,
} from "./supabaseConnector.ts";

const REF = "abcdefghijklmnopqrst";
const URL_VALUE = `https://${REF}.supabase.co`;

Deno.test("normalizes a Supabase project URL", () => {
  assertEquals(normalizeProjectUrl(`${URL_VALUE}/rest/v1?x=1`), URL_VALUE);
  assertEquals(normalizeProjectUrl(`http://${REF}.supabase.co`), null);
  assertEquals(normalizeProjectUrl("https://example.com"), null);
});

Deno.test("extracts the project ref", () => {
  assertEquals(projectRefFromUrl(URL_VALUE), REF);
  assertEquals(projectRefFromUrl("https://example.com"), null);
});

Deno.test("validates auth health and REST with the anon key", async () => {
  const calls: string[] = [];
  const legacyKey = "eyJhbGciOiJIUzI1NiJ9.demo.signature";
  const fakeFetch = ((url: string, init: RequestInit) => {
    calls.push(String(url));
    const headers = init.headers as Record<string, string>;
    assertEquals(headers.apikey, legacyKey);
    assertEquals(headers.Authorization, `Bearer ${legacyKey}`);
    return Promise.resolve(new Response("{}", { status: 200 }));
  }) as unknown as typeof fetch;

  const result = await validateSupabaseConnection(
    { projectUrl: URL_VALUE, anonKey: legacyKey },
    fakeFetch,
  );

  assertEquals(result.ok, true);
  assertEquals(result.projectRef, REF);
  assertEquals(calls, [
    `${URL_VALUE}/auth/v1/health`,
    `${URL_VALUE}/auth/v1/settings`,
  ]);
});

Deno.test("rejects a bad anon key", async () => {
  const fakeFetch = (() =>
    Promise.resolve(new Response("no", { status: 401 }))) as unknown as typeof fetch;

  const result = await validateSupabaseConnection(
    { projectUrl: URL_VALUE, anonKey: "bad" },
    fakeFetch,
  );

  assertEquals(result.ok, false);
  assertEquals(result.error, "auth_health_401");
});
