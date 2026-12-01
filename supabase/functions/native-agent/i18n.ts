// Generate the missing localization keys for generated screens. The model
// only sees the key list and app context; it never reads the project code.

import { callDirect } from "./direct.ts";
import { humanizeKey, mapKeys, missingKeys } from "./i18nKeys.ts";
import { requireModelConfig } from "./models.ts";
import type { Workspace } from "./tools/fs.ts";

export type I18nResult = {
  added: number;
  missing: string[];
  tokens: number;
  cost: number;
};

function escapeDart(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/\$/g, "\\$")
    .replace(/\r?\n/g, "\\n");
}

function inject(
  content: string,
  mapName: string,
  entries: Array<[string, string]>,
): string {
  const marker = `Map<String, String> ${mapName} = {`;
  const start = content.indexOf(marker);
  if (start < 0) return content;
  const open = content.indexOf("{", start);
  const close = content.indexOf("};", open);
  if (open < 0 || close < 0) return content;
  const lines = entries
    .map(([key, value]) => `    '${escapeDart(key)}': '${escapeDart(value)}',`)
    .join("\n");
  return `${content.slice(0, close)}\n${lines}\n  ${content.slice(close)}`;
}

function parseTranslations(content: string): {
  en: Record<string, string>;
  bn: Record<string, string>;
} {
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start < 0 || end <= start) return { en: {}, bn: {} };
  try {
    const parsed = JSON.parse(content.slice(start, end + 1));
    const clean = (value: any): Record<string, string> => {
      if (!value || typeof value !== "object") return {};
      const result: Record<string, string> = {};
      for (const [key, text] of Object.entries(value)) {
        if (typeof text === "string" && text.trim()) result[key] = text.trim();
      }
      return result;
    };
    return { en: clean(parsed?.en), bn: clean(parsed?.bn) };
  } catch {
    return { en: {}, bn: {} };
  }
}

/**
 * Add every missing key to `_en` and `_bn`. Returns the model usage so the
 * calling step can keep its cost accounting accurate.
 */
export async function ensureI18n(
  workspace: Workspace,
  fetchImpl: typeof fetch,
  context: { appName?: string; category?: string; description?: string } = {},
): Promise<I18nResult> {
  const i18n = workspace.get("lib/core/i18n.dart");
  if (!i18n) return { added: 0, missing: [], tokens: 0, cost: 0 };

  const missing = missingKeys(workspace);
  if (missing.length === 0) return { added: 0, missing, tokens: 0, cost: 0 };

  const existing = [...new Set([...mapKeys(i18n, "_en"), ...mapKeys(i18n, "_bn")])];
  let en: Record<string, string> = {};
  let bn: Record<string, string> = {};
  let tokens = 0;
  let cost = 0;

  try {
    const models = requireModelConfig();
    const response = await callDirect(
      models.primary,
      [
        {
          role: "system",
          content:
            "You localize a mobile app. Return ONLY JSON: " +
            '{"en":{"key":"text"},"bn":{"key":"text"}}. ' +
            "Use concise, natural UI text in English and Bangla. " +
            "Never return a key as a value. No markdown.",
        },
        {
          role: "user",
          content:
            `App: ${context.appName ?? "OneClick App"} (${context.category ?? "app"}).\n` +
            `${context.description ?? ""}\n\n` +
            `Existing keys (for tone):\n${existing.slice(0, 40).join("\n")}\n\n` +
            `Missing keys:\n${missing.join("\n")}`,
        },
      ],
      fetchImpl,
      6000,
      "json",
    );
    tokens = Number(response.usage?.total_tokens ?? 0) || 0;
    const stepCost = Number(response.usage?.cost ?? 0);
    if (Number.isFinite(stepCost)) cost = stepCost;
    const parsed = parseTranslations(response.content);
    en = parsed.en;
    bn = parsed.bn;
  } catch {
    // The fallback below still produces readable English/Bangla text.
  }

  const enEntries: Array<[string, string]> = [];
  const bnEntries: Array<[string, string]> = [];
  for (const key of missing) {
    const english = en[key] ?? humanizeKey(key);
    const bangla = bn[key] ?? en[key] ?? humanizeKey(key);
    enEntries.push([key, english]);
    bnEntries.push([key, bangla]);
  }

  let next = inject(i18n, "_en", enEntries);
  next = inject(next, "_bn", bnEntries);
  workspace.set("lib/core/i18n.dart", next);

  return { added: missing.length, missing, tokens, cost };
}
