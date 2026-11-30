# Native Flutter pipeline — runbook

One prompt → AppSpec → Flutter edits → GitHub Actions build → installable debug
APK. The React/Capacitor pipeline is untouched.

## Components

| Piece | Location | Job |
| --- | --- | --- |
| Pinned base | `native/flutter_base/` | Flutter shell: go_router, Riverpod, Drift, en/bn i18n |
| Base snapshot | `supabase/functions/_shared/nativeBase.ts` | Seeded into `project_files` on the first run |
| Spec compiler | `supabase/functions/native-agent/spec.ts` | Prompt → validated `AppSpec` |
| Agent loop | `supabase/functions/native-agent/runNativeAgent.ts` | OpenRouter tool calls on the file workspace |
| QA gate | `supabase/functions/native-agent/qa.ts` | Required files, i18n parity, secrets, local-first |
| Repair factory | `supabase/functions/native-agent/repair.ts` | Policy decisions + repair agent + rebuild |
| Build trigger | `supabase/functions/trigger-native-build/` | `native_builds` row + workflow dispatch |
| Build files | `supabase/functions/native-build-files/` | Serves the file snapshot to Actions |
| Webhook | `supabase/functions/native-build-webhook/` | Steps, run status, repair kick-off, metrics |
| Upload | `supabase/functions/native-build-upload/` | APK to `apk-builds`, 7-day signed URL |
| UI | `src/pages/NativeBuilder.tsx` (`/native`) | Prompt, progress, APK download |

## Secrets (names only)

Existing: `OPENROUTER_API_KEY`, `GITHUB_BUILD_PAT`, `GITHUB_BUILD_REPO`,
`GITHUB_WEBHOOK_SECRET`, `SUPABASE_*`.

Native additions: `NATIVE_AGENT_MODEL` (currently
`deepseek/deepseek-v4.1-flash-1017`), `NATIVE_AGENT_FALLBACK_MODEL`,
`NATIVE_INTERNAL_SECRET`.

The build workflow receives `webhook_secret`, which falls back to
`GITHUB_WEBHOOK_SECRET` inside the Edge functions.

## Repair limits

| Limit | Value |
| --- | --- |
| Build attempts | 5 |
| Test/lint attempts | 3 |
| Runtime attempts | 3 |
| Total attempts | 10 |
| Wall clock | 30 minutes |

The policy lives in `native-agent/repairPolicy.ts` and is unit-tested.

## QA gate

Before `done_native` is accepted, `qa.ts` checks:

- required shell files exist (`main.dart`, `app.dart`, `router.dart`, `i18n.dart`,
  `local_db.dart`, at least one feature screen);
- no `SharedPreferences`, `package:http`, hardcoded keys or generated `.g.dart`
  files;
- `_en` and `_bn` localizations contain the same keys.

Errors are fed back to the model once; a second failure fails the run.

## Metrics

`native_runs` records `time_to_apk_seconds`, `attempt`, `tokens`,
`cost_estimate`, `apk_size_bytes` and the model used. The webhook writes the
APK/timing fields; the agent writes token/cost fields.

## Release signing (not enabled in v1)

v1 ships a **release-mode APK signed with the base's debug key**. It installs
on arm64 phones but is not Play-ready. A universal debug APK is 162 MB and a
universal release APK is 51.5 MB, both over the free 50 MB storage cap, so the
workflow builds `flutter build apk --release --target-platform android-arm64`.

`trigger-native-build` rejects `buildTarget` other than `apk-debug` with
`release_signing_not_enabled`. The workflow has the same guard. To enable
release later:

1. Set `KEYSTORE_ENCRYPTION_KEY` and store the encrypted keystore.
2. Add a native keystore fetch/decrypt step and `android/key.properties`.
3. Build `flutter build apk --release` or `flutter build appbundle --release`.
4. Upload the AAB through `native-build-upload?kind=aab`.

### Play checklist

- `targetSdk` 35+ and 64-bit ABIs (`arm64-v8a`, `armeabi-v7a`).
- Release signing with the upload key; never the debug key.
- `versionCode` strictly higher than the last upload.
- Privacy policy URL and Data safety form match the app.
- Pre-launch report reviewed on Android 13+.
- No auto-publish from this pipeline.

## Manual acceptance

Run the three prompts from `scripts/native/acceptance.mjs`, then on a real
Android 13+ phone:

1. Install the APK from `/native`.
2. Launch and complete the main flow with the network off.
3. Rotate the phone and check for overflow.
4. Reopen the app; local data survives.
5. Confirm no crash dialog and the APK is under 15 minutes old.

## Rollback

- Bad app spec: delete the `app_specs` row; the next run recompiles.
- Bad files: roll back with the `rollback` tool / checkpoint, or re-run the
  prompt.
- Bad deploy: `supabase functions deploy <name>` from the previous commit.
- Token leak: rotate `NATIVE_INTERNAL_SECRET` / `GITHUB_WEBHOOK_SECRET` and
  redeploy the functions.
