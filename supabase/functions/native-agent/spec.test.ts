import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";

import {
  buildFallbackSpec,
  compileSpec,
  detectLanguage,
  parseSpecJson,
  toPackageId,
} from "./spec.ts";

Deno.test("detectLanguage finds Bangla script", () => {
  assertEquals(detectLanguage("হাবিট ট্র্যাকার বানাও"), "bn");
});

Deno.test("detectLanguage falls back to English", () => {
  assertEquals(detectLanguage("Build a habit tracker"), "en");
});

Deno.test("detectLanguage recognises Arabic and Devanagari", () => {
  assertEquals(detectLanguage("تطبيق تتبع العادات"), "ar");
  assertEquals(detectLanguage("आदत ट्रैकर बनाओ"), "hi");
});

Deno.test("toPackageId slugs an app name", () => {
  assertEquals(
    toPackageId("My Habit Tracker!"),
    "com.oneclickstudio.my_habit_tracker",
  );
});

Deno.test("toPackageId survives names with no latin letters", () => {
  assertEquals(toPackageId("হাবিট"), "com.oneclickstudio.app");
});

Deno.test("parseSpecJson fills identity and validates", () => {
  const spec = parseSpecJson(
    '```json\n{"appName":"My Habit Tracker","screens":[{"key":"home","label":"Today","purpose":"Track habits","route":"/","components":["list"],"data":["habits"]}]}\n```',
    "Build a habit tracker",
  );

  assertEquals(spec.packageId, "com.oneclickstudio.my_habit_tracker");
  assertEquals(spec.language, "en");
  assertEquals(spec.screens.length, 1);
});

Deno.test("parseSpecJson keeps the archetype and screen contract", () => {
  const spec = parseSpecJson(
    JSON.stringify({
      appName: "Shop Wave",
      archetype: "commerce",
      screens: [{
        key: "cart",
        label: "Cart",
        purpose: "Review items before checkout",
        route: "/cart",
        sections: ["appBar", "itemList", "checkoutBar"],
        states: ["loading", "empty", "error", "content"],
        actions: ["Change quantity", "Checkout -> /checkout"],
        navigation: ["/checkout"],
        tests: ["empty cart offers browse"],
        data: ["cart_items"],
      }],
    }),
    "Build a shop",
  );

  assertEquals(spec.archetype, "commerce");
  assertEquals(spec.screens[0].sections, ["appBar", "itemList", "checkoutBar"]);
  assertEquals(spec.screens[0].actions?.length, 2);
  assertEquals(spec.screens[0].navigation, ["/checkout"]);
  assertEquals(spec.screens[0].tests?.length, 1);
});

Deno.test("screen contract arrays default to empty", () => {
  const spec = parseSpecJson(
    JSON.stringify({
      appName: "Notes",
      screens: [{ key: "home", label: "Home", purpose: "List notes", route: "/" }],
    }),
    "Build notes",
  );

  assertEquals(spec.archetype, "custom");
  assertEquals(spec.screens[0].sections, []);
  assertEquals(spec.screens[0].states, []);
  assertEquals(spec.screens[0].actions, []);
});

function screens(count: number, extra: Record<string, unknown> = {}) {
  return Array.from({ length: count }, (_, index) => ({
    key: index === 0 ? "calculator" : `screen-${index}`,
    label: index === 0 ? "Calculator" : `Screen ${index}`,
    purpose: "Use this screen.",
    route: index === 0 ? "/" : `/screen-${index}`,
    components: ["form"],
    data: [],
    ...(index === 1 ? extra : {}),
  }));
}

Deno.test("a utility app with 17 screens is rejected by the scope guard", () => {
  let threw = false;
  try {
    parseSpecJson(
      JSON.stringify({ appName: "Calc", screens: screens(17) }),
      "Build a simple calculator app",
    );
  } catch (error) {
    threw = true;
    assertEquals(String(error).includes("utility app must have 3-6 screens"), true);
  }
  assertEquals(threw, true);
});

Deno.test("a utility app with 3 core screens is accepted", () => {
  const spec = parseSpecJson(
    JSON.stringify({ appName: "Calc", screens: screens(3) }),
    "Build a simple calculator app",
  );
  assertEquals(spec.screens.length, 3);
});

Deno.test("a utility app rejects an unrequested settings screen", () => {
  let threw = false;
  try {
    parseSpecJson(
      JSON.stringify({
        appName: "Calc",
        screens: screens(3, {
          key: "settings",
          label: "Settings",
          purpose: "Adjust preferences.",
          route: "/settings",
        }),
      }),
      "Build a simple calculator app",
    );
  } catch (error) {
    threw = true;
    assertEquals(String(error).includes("settings screen"), true);
  }
  assertEquals(threw, true);
});

Deno.test("a utility app keeps settings when the user asked for it", () => {
  const spec = parseSpecJson(
    JSON.stringify({
      appName: "Calc",
      screens: screens(3, {
        key: "settings",
        label: "Settings",
        purpose: "Adjust preferences.",
        route: "/settings",
      }),
    }),
    "Build a calculator app with settings",
  );
  assertEquals(spec.screens.length, 3);
});

Deno.test("a multi-feature app is not capped by the utility guard", () => {
  const spec = parseSpecJson(
    JSON.stringify({ appName: "StudyHub", screens: screens(15) }),
    "Build a learning app with courses, lessons, quizzes and progress",
  );
  assertEquals(spec.screens.length, 15);
});

Deno.test("a utility fallback stays small", () => {
  const spec = buildFallbackSpec("Build a simple calculator app");
  assertEquals(spec.screens.length, 2);
  assertEquals(spec.screens.some((screen) => screen.key === "settings"), false);
});

Deno.test("parseSpecJson rejects junk", () => {
  let threw = false;
  try {
    parseSpecJson("I cannot do that", "Build a habit tracker");
  } catch {
    threw = true;
  }
  assertEquals(threw, true);
});

Deno.test("buildFallbackSpec is a valid three-screen spec", () => {
  const spec = buildFallbackSpec("Build an expense tracker");

  assertEquals(spec.screens.length, 3);
  assertEquals(spec.auth, "none");
  assertEquals(spec.dataModels, []);
});

Deno.test("compileSpec without NATIVE_AGENT_MODEL fails clearly", async () => {
  await assertRejects(
    () => compileSpec("Build a habit tracker", { models: { primary: "" } }),
    Error,
    "NATIVE_AGENT_MODEL",
  );
});

Deno.test("compileSpec retries once and falls back deterministically", async () => {
  const calls: string[] = [];
  const failingFetch = ((_url: string, init: RequestInit) => {
    calls.push(String(init.body));
    return Promise.resolve(
      new Response(JSON.stringify({
        choices: [{ message: { content: "not json" } }],
      }), { status: 200 }),
    );
  }) as unknown as typeof fetch;

  const spec = await compileSpec("Build a habit tracker", {
    models: { primary: "test/model" },
    fetchImpl: failingFetch,
  });

  assertEquals(calls.length, 2);
  assertEquals(spec.screens.length, 3);
  assertEquals(spec.packageId.startsWith("com.oneclickstudio."), true);
});

Deno.test("compileSpec accepts a valid model response on the first try", async () => {
  let calls = 0;
  const goodFetch = (() => {
    calls += 1;
    return Promise.resolve(
      new Response(JSON.stringify({
        choices: [{
          message: {
            content: JSON.stringify({
              appName: "Pocket Budget",
              screens: [
                { key: "home", label: "Home", purpose: "See balance", route: "/" },
                { key: "add", label: "Add", purpose: "Add an expense", route: "/add" },
                { key: "stats", label: "Stats", purpose: "See the month", route: "/stats" },
              ],
            }),
          },
        }],
      }), { status: 200 }),
    );
  }) as unknown as typeof fetch;

  const spec = await compileSpec("Build an expense tracker", {
    models: { primary: "test/model" },
    fetchImpl: goodFetch,
  });

  assertEquals(calls, 1);
  assertEquals(spec.appName, "Pocket Budget");
  assertEquals(spec.screens.length, 3);
  assertEquals(spec.packageId, "com.oneclickstudio.pocket_budget");
});
