import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { validatePatAccess } from "./supabasePat.ts";

const REF = "abcdefghijklmnopqrst";

Deno.test("a valid PAT can read the project", async () => {
  const fakeFetch = ((url: string, init: RequestInit) => {
    assertEquals(url, `https://api.supabase.com/v1/projects/${REF}`);
    assertEquals((init.headers as Record<string, string>).Authorization, "Bearer pat");
    return Promise.resolve(new Response("{}", { status: 200 }));
  }) as unknown as typeof fetch;

  assertEquals(await validatePatAccess(REF, "pat", fakeFetch), {
    ok: true,
    status: 200,
  });
});

Deno.test("a forbidden PAT is reported as pat_forbidden", async () => {
  const fakeFetch = (() =>
    Promise.resolve(new Response("{}", { status: 403 }))) as unknown as typeof fetch;

  const result = await validatePatAccess(REF, "bad", fakeFetch);
  assertEquals(result.ok, false);
  assertEquals(result.error, "pat_forbidden");
});

Deno.test("empty PAT and bad refs are rejected before network", async () => {
  assertEquals((await validatePatAccess(REF, "")).error, "missing_pat");
  assertEquals((await validatePatAccess("bad", "pat")).error, "invalid_project_ref");
});
