import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import {
  applyBlueprintDefaults,
  BLUEPRINTS,
  blueprintPrompt,
  isBlueprintArchetype,
  type BlueprintArchetype,
} from "./blueprints.ts";
import { parseSpecJson } from "./spec.ts";

const ARCHETYPES: BlueprintArchetype[] = [
  "commerce",
  "learning",
  "booking",
  "saas",
  "finance",
  "social",
];

Deno.test("every archetype has 15 unique screens and one root route", () => {
  for (const archetype of ARCHETYPES) {
    const screens = BLUEPRINTS[archetype];
    assertEquals(screens.length, 15, `${archetype} screen count`);
    assertEquals(
      new Set(screens.map((screen) => screen.key)).size,
      screens.length,
      `${archetype} duplicate keys`,
    );
    assertEquals(
      screens.filter((screen) => screen.route === "/").length,
      1,
      `${archetype} root route`,
    );
    for (const screen of screens) {
      assertEquals(screen.sections.length > 0, true, screen.key);
      assertEquals(screen.states.length > 0, true, screen.key);
    }
  }
});

Deno.test("the blueprint prompt lists every archetype", () => {
  const prompt = blueprintPrompt();
  for (const archetype of ARCHETYPES) {
    assertEquals(prompt.includes(`${archetype}:`), true, archetype);
  }
  assertEquals(isBlueprintArchetype("commerce"), true);
  assertEquals(isBlueprintArchetype("utility"), false);
});

Deno.test("empty contract fields are filled from the blueprint", () => {
  const spec: any = {
    archetype: "commerce",
    screens: [
      {
        key: "cart",
        sections: [],
        states: [],
        actions: [],
        navigation: [],
      },
    ],
  };

  applyBlueprintDefaults(spec);

  assertEquals(spec.screens[0].sections, ["appBar", "list"]);
  assertEquals(spec.screens[0].states.includes("empty"), true);
  assertEquals(spec.screens[0].actions.includes("Checkout -> /checkout"), true);
  assertEquals(spec.screens[0].navigation.includes("/checkout"), true);
});

Deno.test("explicit contract fields are not overwritten", () => {
  const spec: any = {
    archetype: "commerce",
    screens: [
      {
        key: "cart",
        sections: ["custom"],
        states: ["content"],
        actions: ["Pay"],
        navigation: [],
      },
    ],
  };

  applyBlueprintDefaults(spec);

  assertEquals(spec.screens[0].sections, ["custom"]);
  assertEquals(spec.screens[0].states, ["content"]);
  assertEquals(spec.screens[0].actions, ["Pay"]);
  assertEquals(spec.screens[0].navigation.includes("/checkout"), true);
});

Deno.test("parseSpecJson enriches a commerce contract from the blueprint", () => {
  const spec = parseSpecJson(
    JSON.stringify({
      appName: "Shop",
      archetype: "commerce",
      screens: [
        { key: "home", label: "Home", purpose: "Shop", route: "/" },
        { key: "cart", label: "Cart", purpose: "Checkout", route: "/cart" },
      ],
    }),
    "Build an online shop",
  );

  const cart = spec.screens.find((screen) => screen.key === "cart") as any;
  assertEquals(cart?.states.includes("empty"), true);
  assertEquals(cart?.actions.includes("Checkout -> /checkout"), true);
});
