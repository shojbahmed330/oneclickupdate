// Colour parsing for the native edit fast-path. Kept import-free so it can be
// unit-tested without Supabase or a model call.

const NAMED: Array<[RegExp, string]> = [
  [/\b(dark\s+)?navy(\s+blue)?\b/i, "#0A1F44"],
  [/\bmidnight(\s+blue)?\b/i, "#0B1026"],
  [/\broyal\s+blue\b/i, "#1E40AF"],
  [/\bocean\s+blue\b/i, "#0369A1"],
  [/\bsky\s+blue\b/i, "#0284C7"],
  [/\bblue\b/i, "#2563EB"],
  [/\bforest\s+green\b/i, "#166534"],
  [/\bemerald\b/i, "#047857"],
  [/\bgreen\b/i, "#16A34A"],
  [/\b(violet|purple)\b/i, "#7C3AED"],
  [/\b(rose|pink)\b/i, "#DB2777"],
  [/\bred\b/i, "#DC2626"],
  [/\borange\b/i, "#EA580C"],
  [/\b(amber|yellow)\b/i, "#D97706"],
  [/\bteal\b/i, "#0D9488"],
  [/\bblack\b/i, "#111827"],
  [/\bwhite\b/i, "#F8FAFC"],
];

/** Return a #RRGGBB seed colour when the message is a global colour change. */
export function parseColor(prompt: string): string | null {
  const hex = prompt.match(/#([0-9a-fA-F]{6})\b/);
  if (hex) return `#${hex[1].toUpperCase()}`;
  for (const [pattern, value] of NAMED) {
    if (pattern.test(prompt)) return value;
  }
  return null;
}
