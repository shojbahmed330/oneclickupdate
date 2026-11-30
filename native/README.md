# Native Flutter pipeline (v1)

One prompt -> a generated Flutter app -> a debug APK built on GitHub Actions.
This folder is parallel to the existing React/Capacitor pipeline; nothing here
changes the current product.

## Layout

- `flutter_base/` — pinned Flutter project the agent edits (never regenerated
  from scratch). Shell: Material 3, go_router, Riverpod, Drift, en/bn i18n.
- `scripts/apply_files.mjs` — applies the `native-build-files` JSON snapshot to
  the checkout. Only `lib/`, `assets/`, `test/`, `pubspec.yaml` and
  `analysis_options.yaml` are writable.
- `scripts/patch_android.mjs` — writes app name, applicationId, versionName and
  versionCode into the Android project.
- `scripts/upload_apk.mjs` — uploads the APK to `native-build-upload` and prints
  its URL.
- `scripts/notify.mjs` — posts `step_done`, `build_done` and `build_failed`
  events to `native-build-webhook` with `x-build-secret`.
- `fixtures/base-files.json` — small snapshot used to verify the apply path
  without the agent.

## Workflow contract

`.github/workflows/build-flutter-apk.yml` is dispatched with:

| Input | Meaning |
| --- | --- |
| `build_id` | `native_builds.id`; also the concurrency group |
| `files_url` | `native-build-files` URL; returns `{ files, app_name, ... }` |
| `callback_url` | `native-build-webhook` URL |
| `webhook_secret` | shared secret for files, upload and webhook |
| `app_name` / `package_id` / `version_name` / `version_code` | Android identity |

The upload URL is derived from the callback origin:
`<origin>/functions/v1/native-build-upload?build_id=...&kind=apk`.

Events posted: `step_done` (pub_get, analyze, test, build),
`build_done` (with `apk_url`) and `build_failed` (with a structured `error`
carrying the failing stage and log tail).

## Local checks

```bash
cd native/flutter_base
flutter pub get
dart run build_runner build
flutter analyze
flutter test
flutter build apk --debug
```

Fixture check (from the repo root):

```bash
node native/scripts/apply_files.mjs native/fixtures/base-files.json native/flutter_base
```

## Pinned versions

- Flutter: `.flutter-version` (repo root, YAML read by `subosito/flutter-action`
  as `.environment.flutter`).
- Packages: `native/flutter_base/pubspec.lock`, committed so cloud builds are
  reproducible.
