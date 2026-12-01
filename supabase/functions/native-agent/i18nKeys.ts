// Pure i18n helpers: key extraction, map parsing and a fallback humanizer.
// Kept free of model/network imports so QA and tests can use it.

import type { Workspace } from "./tools/fs.ts";

export const KEY_PATTERN = /^[A-Za-z0-9_.]+$/;

/** Every t('key') / t("key") used by a generated screen. */
export function screenTextKeys(workspace: Workspace): string[] {
  const keys = new Set<string>();
  for (const [path, content] of workspace) {
    if (!path.startsWith("lib/features/") || !path.endsWith(".dart")) continue;
    for (
      const match of content.matchAll(
        /\bt\(\s*(['"])([A-Za-z0-9_.]+)\1\s*(?:,|\))/g,
      )
    ) {
      if (KEY_PATTERN.test(match[2])) keys.add(match[2]);
    }
  }
  return [...keys].sort();
}

/**
 * Locates a `Map<String, String> _en = { ... };` block. Tolerates `const`,
 * explicit type arguments and whitespace differences.
 */
export function mapBlockRange(
  content: string,
  mapName: string,
): { open: number; close: number } | null {
  const re = new RegExp(
    `Map<String,\\s*String>\\s+${mapName}\\s*=\\s*(?:<String,\\s*String>)?\\s*\\{`,
  );
  const match = re.exec(content);
  if (!match) return null;
  const open = content.indexOf("{", match.index);
  const close = content.indexOf("};", open);
  if (open < 0 || close < 0) return null;
  return { open, close };
}

/** Keys present in a `Map<String, String> _en = { ... };` block. */
export function mapKeys(content: string, mapName: string): string[] {
  const range = mapBlockRange(content, mapName);
  if (!range) return [];
  const block = content.slice(range.open + 1, range.close);
  return [...block.matchAll(/'([^']+)'\s*:/g)].map((match) => match[1]);
}

export function missingKeys(workspace: Workspace): string[] {
  const i18n = workspace.get("lib/core/i18n.dart");
  if (!i18n) return [];
  const en = new Set(mapKeys(i18n, "_en"));
  const bn = new Set(mapKeys(i18n, "_bn"));
  return screenTextKeys(workspace).filter((key) => !en.has(key) || !bn.has(key));
}

const WORD_MAP: Record<string, string> = {
  title: "Title",
  empty: "Nothing here yet",
  error: "Something went wrong",
  retry: "Retry",
  browse: "Browse",
  searchHint: "Search products",
  seeAll: "See all",
  addToCart: "Add to cart",
  added: "Added",
  remove: "Remove",
  total: "Total",
  checkout: "Checkout",
  placeOrder: "Place order",
  email: "Email",
  password: "Password",
  name: "Name",
  phone: "Phone",
  save: "Save",
  saved: "Saved",
  signIn: "Sign in",
  signOut: "Sign out",
  createAccount: "Create account",
  haveAccount: "I already have an account",
  toSignup: "Create an account",
  darkMode: "Dark mode",
  language: "Language",
  english: "English",
  bangla: "বাংলা",
  settings: "Settings",
  profile: "Profile",
  orders: "Orders",
  wishlist: "Wishlist",
  cart: "Cart",
  categories: "Categories",
  featured: "Featured",
  quantity: "Quantity",
  delivery: "Delivery",
  payment: "Payment",
  address: "Address",
  summary: "Summary",
  items: "Items",
  results: "Results",
};

/** Readable fallback when the translation model is unavailable. */
export function humanizeKey(key: string): string {
  const parts = key.split(".");
  const last = parts[parts.length - 1] ?? key;
  if (WORD_MAP[last]) return WORD_MAP[last];
  const words = last
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .trim();
  if (!words) return key;
  return words.charAt(0).toUpperCase() + words.slice(1);
}
