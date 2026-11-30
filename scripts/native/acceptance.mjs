// Structural acceptance for the native pipeline. Runs without a browser or
// Flutter build; the three real prompts still need a signed-in session and an
// Android 13+ phone.
//
// Usage: node scripts/native/acceptance.mjs

import { access } from "node:fs/promises";
import path from "node:path";

const required = [
  ".flutter-version",
  ".github/workflows/build-flutter-apk.yml",
  "native/flutter_base/analysis_options.yaml",
  "native/flutter_base/pubspec.yaml",
  "native/flutter_base/lib/app/router.dart",
  "native/flutter_base/lib/core/i18n.dart",
  "native/flutter_base/lib/core/storage/local_db.dart",
  "native/flutter_base/test/smoke_test.dart",
  "supabase/functions/native-agent/spec.ts",
  "supabase/functions/native-agent/runNativeAgent.ts",
  "supabase/functions/native-agent/repair.ts",
  "supabase/functions/native-agent/qa.ts",
  "supabase/functions/native-build-files/index.ts",
  "supabase/functions/native-build-webhook/index.ts",
  "supabase/functions/native-build-upload/index.ts",
  "supabase/functions/trigger-native-build/index.ts",
  "supabase/migrations/20261130120000_native_pipeline.sql",
  "supabase/migrations/20261130130000_native_metrics.sql",
  "docs/native-runbook.md",
  "scripts/native/fixtures/habit/expect.json",
  "src/pages/NativeBuilder.tsx",
];

let failures = 0;
for (const relative of required) {
  try {
    await access(path.resolve(relative));
    console.log(`ok   ${relative}`);
  } catch {
    console.log(`MISS ${relative}`);
    failures += 1;
  }
}

console.log("\n== Acceptance prompts (manual, signed-in) ==");
for (const prompt of [
  "Build a 3-screen habit tracker.",
  "হabit ট্র্যাকার বানাও।",
  "Build a simple expense tracker with categories.",
]) {
  console.log(`- ${prompt}`);
}

console.log(`
For each prompt verify:
  1. valid AppSpec: language, 3–8 screens, packageId
  2. flutter analyze clean and flutter test pass in the build log
  3. debug APK ready in under 15 minutes
  4. APK installs and launches on Android 13+
  5. main flow works offline
  6. /native shows the download link
`);

if (failures > 0) {
  console.error(`Acceptance structure FAILED: ${failures} missing path(s).`);
  process.exit(1);
}
console.log("Acceptance structure passed.");
