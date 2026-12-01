import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { parseColor } from "./colors.ts";

Deno.test("dark navy blue maps to a navy seed", () => {
  assertEquals(parseColor("make the colour dark navy blue"), "#0A1F44");
  assertEquals(parseColor("Change the theme color to navy"), "#0A1F44");
});

Deno.test("hex colours win", () => {
  assertEquals(parseColor("use #0a1f44 for the app"), "#0A1F44");
});

Deno.test("non-colour edits are not theme edits", () => {
  assertEquals(parseColor("add a wishlist screen"), null);
  assertEquals(parseColor("make the buttons rounded"), null);
});
