// Login and signup previously used different password hashes, so a newly
// created account could never sign in. Keep one deterministic hash.

import type { Workspace } from "./tools/fs.ts";

const SIGNUP = "lib/features/signup/signup_screen.dart";

export function fixSignupHash(workspace: Workspace): string[] {
  const content = workspace.get(SIGNUP);
  if (!content) return [];
  const replacement =
    "String _hash(String s) => s.codeUnits.fold<int>(0, (a, b) => (a * 31 + b) & 0x7fffffff).toString();";
  if (content.includes(replacement)) return [];
  const next = content.replace(
    /String _hash\(String value\) \{[\s\S]*?\n  \}/,
    replacement,
  );
  if (next === content) return [];
  workspace.set(SIGNUP, next);
  return [SIGNUP];
}
