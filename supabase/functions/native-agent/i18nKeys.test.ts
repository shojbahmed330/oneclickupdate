import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { humanizeKey, mapKeys, missingKeys, screenTextKeys } from "./i18nKeys.ts";

function workspace(): Map<string, string> {
  return new Map<string, string>([
    [
      "lib/core/i18n.dart",
      `static const Map<String, String> _en = {'home.title': 'Home'};
static const Map<String, String> _bn = {'home.title': 'হোম'};`,
    ],
    [
      "lib/features/home/home_screen.dart",
      `Text(l10n.t('home.title'));
Text(l10n.t('home.searchHint'));
Text(l10n.t('cart.empty'));`,
    ],
  ]);
}

Deno.test("extracts every t() key from screens", () => {
  assertEquals(screenTextKeys(workspace()), ["cart.empty", "home.searchHint", "home.title"]);
});

Deno.test("reads map keys and reports missing translations", () => {
  assertEquals(mapKeys(workspace().get("lib/core/i18n.dart")!, "_en"), ["home.title"]);
  assertEquals(missingKeys(workspace()), ["cart.empty", "home.searchHint"]);
});

Deno.test("humanizes unknown keys as a safe fallback", () => {
  assertEquals(humanizeKey("cart.empty"), "Nothing here yet");
  assertEquals(humanizeKey("home.searchHint"), "Search products");
  assertEquals(humanizeKey("orderDetail.placedOn"), "Placed on");
});
