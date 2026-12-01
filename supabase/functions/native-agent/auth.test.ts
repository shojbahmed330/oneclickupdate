import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { fixSignupHash } from "./auth.ts";

Deno.test("signup hash is normalised to the login hash", () => {
  const workspace = new Map<string, string>([
    [
      "lib/features/signup/signup_screen.dart",
      `class SignupScreen {
  String _hash(String value) {
    var h = 0x811c9dc5;
    for (final unit in value.codeUnits) {
      h = (h ^ unit) * 0x01000193 & 0x7fffffff;
    }
    return h.toRadixString(16).padLeft(8, '0');
  }
}
`,
    ],
  ]);

  const changed = fixSignupHash(workspace);
  assertEquals(changed, ["lib/features/signup/signup_screen.dart"]);
  assertEquals(
    workspace.get("lib/features/signup/signup_screen.dart")?.includes("0x811c9dc5"),
    false,
  );
  assertEquals(
    workspace.get("lib/features/signup/signup_screen.dart")?.includes("a * 31 + b"),
    true,
  );
});
