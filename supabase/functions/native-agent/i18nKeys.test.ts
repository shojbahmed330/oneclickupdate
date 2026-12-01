import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { ensureI18n } from "./i18n.ts";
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

Deno.test("extracts double-quoted keys and keys with arguments", () => {
  const files = workspace();
  files.set(
    "lib/features/settings/settings_screen.dart",
    'Text(t("settings.title"));\nText(t("convert.to", count: 1));\n',
  );

  const keys = screenTextKeys(files);
  assertEquals(keys.includes("settings.title"), true);
  assertEquals(keys.includes("convert.to"), true);
});

Deno.test("map parsing tolerates const, whitespace and explicit type args", () => {
  const content = `static const Map<String, String> _en = <String, String>{
    'home.title': 'Home',
  };`;

  assertEquals(mapKeys(content, "_en"), ["home.title"]);
});

Deno.test("ensureI18n injects fallback keys without a model", async () => {
  const files = workspace();
  const noNetwork = (() => {
    throw new Error("no network");
  }) as unknown as typeof fetch;

  const result = await ensureI18n(files, noNetwork);

  assertEquals(result.added, 2);
  assertEquals(missingKeys(files), []);
  assertEquals(files.get("lib/core/i18n.dart")?.includes("'cart.empty'"), true);
  assertEquals(files.get("lib/core/i18n.dart")?.includes("'home.searchHint'"), true);
});

Deno.test("humanizes unknown keys as a safe fallback", () => {
  assertEquals(humanizeKey("cart.empty"), "Nothing here yet");
  assertEquals(humanizeKey("home.searchHint"), "Search products");
  assertEquals(humanizeKey("orderDetail.placedOn"), "Placed on");
});
