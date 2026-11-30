#!/usr/bin/env bash
# Native v1 release preflight. This does NOT sign anything: v1 ships debug
# APKs only. It verifies the repo is in a releasable state and prints the
# Play checklist that must be completed by hand.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"

fail=0
check() {
  if [ -e "$1" ]; then
    echo "ok   $1"
  else
    echo "MISS $1"
    fail=1
  fi
}

echo "== Native pipeline preflight =="
check ".flutter-version"
check "native/flutter_base/pubspec.lock"
check ".github/workflows/build-flutter-apk.yml"
check "supabase/migrations/20261130120000_native_pipeline.sql"
check "supabase/functions/native-agent/index.ts"
check "supabase/functions/native-build-webhook/index.ts"
check "supabase/functions/trigger-native-build/index.ts"
check "docs/native-runbook.md"

echo
echo "== Flutter base checks =="
if [ "${SKIP_TESTS:-0}" != "1" ]; then
  (cd native/flutter_base && flutter analyze && flutter test)
else
  echo "skipped (SKIP_TESTS=1)"
fi

echo
echo "== Release signing =="
echo "v1: debug APKs only. Do not tag a Play release until:"
echo "  - KEYSTORE_ENCRYPTION_KEY is set and the native keystore step exists"
echo "  - release build target is implemented in build-flutter-apk.yml"
echo "  - targetSdk >= 35, 64-bit ABIs, versionCode monotonic"
echo "  - privacy policy + Data safety form are live"
echo "  - pre-launch report reviewed on Android 13+"

if [ "$fail" -ne 0 ]; then
  echo "Preflight FAILED: missing files above."
  exit 1
fi
echo "Preflight passed."
