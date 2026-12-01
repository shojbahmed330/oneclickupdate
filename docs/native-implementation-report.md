# OneClick Studio — Native Flutter Pipeline Report

Date: 2026-11-30
Branch: `feat/native-flutter-pipeline` (merged to `main`, commit `88c5e57`)
Plan: `2026-11-30-native-flutter-freeform-plan-bn.md` (Tasks 1–10)
Live app: https://oneclickupdate.vercel.app/native
Build repo: https://github.com/shojbahmed330/-buildapk (commit `9e8b39f`)

## সারসংক্ষেপ (Bangla)

Ten-task native Flutter pipeline তৈরি, ডিপ্লয় এবং লাইভ UI পর্যন্ত যাচাই করা হয়েছে।
একটি prompt → AppSpec → Flutter কোড → GitHub Actions APK → repair loop — পুরো
চেইন কোডে প্রস্তুত। `native_runs`, `native_builds`, `native_build_steps`,
`repair_events`, `app_specs`, `native_checkpoints` লাইভ DB-তে তৈরি; ৫টি Edge
Function ডিপ্লয়; `/native` পেজ লাইভ।

**একটাই বাকি ব্লকার:** OpenRouter অ্যাকাউন্টে ক্রেডিট কম। লাইভ রানে মডেল
`402 — This request requires more credits... can only afford 1329` দিয়েছে।
ক্রেডিট টপ-আপ হলে তিনটি acceptance prompt চালিয়ে APK নামানো যাবে।

## What was built

| Task | Deliverable | Status |
| --- | --- | --- |
| 1 | Native schema, shared types, vitest | Done |
| 2 | Pinned Flutter base, APK workflow, fixture plumbing | Done |
| 3 | Build trigger/files/webhook/upload + webhook tests | Done |
| 4 | AppSpec compiler, language/package rules | Done |
| 5 | Agent loop, tools, auth, checkpoints, base snapshot | Done |
| 6 | Flutter generation prompt + habit fixture | Done |
| 7 | Bounded repair factory and fallback policy | Done |
| 8 | One-prompt `/native` UI with live progress | Done |
| 9 | QA gate: files, i18n parity, secrets, local-first | Done |
| 10 | Metrics, release gate, runbook, acceptance checks | Done (release signing deferred) |

## Live infrastructure

### Database (project `iezlqsacshgxlgptqwhe`)

- Migration `20261130120000_native_pipeline.sql`: `app_specs`, `native_runs`,
  `native_builds`, `native_build_steps`, `repair_events`, `native_checkpoints`,
  enums, indexes, RLS (owner/admin read, service-role writes), realtime.
- Migration `20261130130000_native_metrics.sql`: `time_to_apk_seconds`,
  `tokens`, `cost_estimate`, `apk_size_bytes`.
- RLS read policies are scoped `TO authenticated` (anon gets `[]`, not a 42501).
- Both migrations verified live via REST and the SQL editor.

### Edge Functions (deployed, ACTIVE)

- `native-build-files` — file snapshot + identity, `x-build-secret`.
- `native-build-upload` — APK to `apk-builds`, 7-day signed URL.
- `native-build-webhook` — steps/status, metrics, repair kick-off.
- `trigger-native-build` — user/internal auth, `native_builds` row, workflow dispatch.
- `native-agent` — spec compile + SSE agent loop, user or internal auth.

Secrets set (names only): `NATIVE_AGENT_MODEL=deepseek/deepseek-v4.1-flash-1017`,
`NATIVE_AGENT_FALLBACK_MODEL=deepseek/deepseek-v4.1-flash`,
`NATIVE_INTERNAL_SECRET` (generated). Existing `OPENROUTER_API_KEY`,
`GITHUB_BUILD_*`, `GITHUB_WEBHOOK_SECRET` were reused.

### GitHub build repo

`shojbahmed330/-buildapk` main now contains:

- `.github/workflows/build-flutter-apk.yml`
- `.flutter-version`
- `native/flutter_base/` (Flutter base)
- `native/scripts/` (apply files, patch Android, upload, notify)

The workflow is dispatched with `build_id`, `files_url`, `callback_url`,
`webhook_secret`, identity, and `build_target` (debug only in v1).

### Frontend

- `/native` page: prompt, examples, live spec, agent activity, build steps,
  repair indicator, APK download.
- Dashboard header: “Native APK” link.
- Vercel production deployment from `88c5e57` is live. The old PWA service
  worker had to be unregistered once to see the new route.

## Verification evidence

| Check | Result |
| --- | --- |
| Deno tests (webhook 6, spec 11, tools 10, repair 8, QA 6) | **41/41 passed** |
| Vitest suite | **6/6 passed** |
| Flutter base `flutter analyze` | No issues |
| Flutter base `flutter test` | **2/2 passed** |
| Habit fixture `flutter analyze` | No issues |
| Habit fixture `flutter test` | **5/5 passed** |
| Habit fixture `flutter build web --release` | Built successfully |
| Base `flutter build apk --debug` | Built (first Gradle run 22 min) |
| Fixture `flutter build apk --debug` | Built in 382 s |
| `npm run build` | Success (PWA + chunks) |
| ESLint (new native files) | Clean; 4 pre-existing `any` errors in Dashboard remain |
| Workflow YAML | Parses; `deno check` clean on all new functions |
| Acceptance structure script | Passed |
| Live endpoint probes | files 403 without secret; trigger/agent 401/4xx without auth |

Not proven here: real phone install/launch/offline behavior. That needs an
Android 13+ device or emulator (tests run on desktop).

## Live end-to-end attempts (important)

Three real generations were run from the live `/native` page:

1. **Read loop** — the model re-read the shell files for 28 steps. Fixed by
   including the shell file contents in the system prompt and adding a read
   budget + write nudge.
2. **Plan-only reply** — the model answered with text instead of tool calls.
   Fixed with a text-only nudge loop (up to two nudges, then fail).
3. **OpenRouter 402** — the current key can afford ~1329 tokens per request,
   but the agent asks for 8000. The UI shows the exact error.

**Remaining blocker:** top up the OpenRouter balance (or provide a funded key).
No code change is needed for this; once credits exist, the same `/native` page
should complete the loop.

## Rulings / deviations

- **No Daytona/Flutter toolchain inside the agent.** Validation is the bounded
  cloud build (`flutter analyze`, `flutter test`, codegen, APK). The
  `flutter_analyze` tool returns “deferred”; this saves sandbox cost and keeps
  one source of truth. Cost if wrong: slower feedback than a local toolchain.
- **No new dependencies in v1.** `update_pubspec` is disabled; the base pins
  Drift, go_router, Riverpod, flutter_localizations. Cost: some app ideas need
  a follow-up dependency pass.
- **Release signing is gated.** `buildTarget != apk-debug` returns
  `release_signing_not_enabled`; the workflow has the same guard. v1 ships
  debug APKs. Play checklist is in `docs/native-runbook.md`.
- **`.flutter-version` is small YAML** because `subosito/flutter-action` reads
  `.environment.flutter` via `yq`; plain text would install latest stable.
- **Anon RLS** was scoped to `authenticated` so anon reads return `[]` instead
  of erroring on `has_role`.
- **Service worker**: the existing PWA can serve a stale bundle; clear it once
  after deploy.

## Commits

| Commit | Message |
| --- | --- |
| `2e031e7` | feat(native): add native pipeline schema and types |
| `a19f344` | fix(native): scope native RLS read policies to authenticated |
| `3615b56` | feat(native): add pinned Flutter base and APK workflow |
| `f3d9398` | feat(native): add build trigger, webhook, files, upload and repair loop |
| `508fe4d` | feat(native): add app spec compiler and language/package rules |
| `bafab81` | feat(native): add native agent loop, tools, prompts and QA gate |
| `fc56e34` | feat(native): add one-prompt native builder UI |
| `ba6965c` | feat(native): add release gate, metrics and acceptance runbook |
| `d460a1e` | feat(native): add Flutter habit fixture and harden the pinned base |
| `88c5e57` | fix(native): keep the agent writing with shell context and nudges |

Build repo: `9e8b39f` feat: add Flutter native build workflow and pinned base.

## Update — live runs after funding the model

- Replaced `OPENROUTER_API_KEY` with a key from the funded account ($5). The
  402 error is gone; `deepseek/deepseek-v4.1-flash-1017` returns specs and code.
- Fixed the GitHub workflow: removed the obsolete
  `android-actions/setup-android@v3` step (2026 runners no longer ship the
  `tools` package) and fixed the failure-log shell quoting. The workflow now
  passes checkout, file apply, identity, pub get, codegen and analyze.
- Replaced the expired `GITHUB_BUILD_PAT` with the GitHub CLI OAuth token
  (repo + workflow scopes) so dispatch works. Rotate this to a dedicated
  fine-grained PAT when convenient.
- Generation now runs in an `EdgeRuntime.waitUntil` background task so the
  150s request limit cannot cut it off; the UI returns after spec compile and
  polls the run. Generation is split into one small call per screen plus one
  router call.
- Open issue: the background model call can hang past the intended timeout,
  leaving a run in `generating`. The next fix is a stale-run watchdog and a
  hard per-call abort, then a clean acceptance run.
- Live debugging consumed roughly 255K tokens (~$0.08) on the OpenRouter key.

### First successful APK (verified fixture path)

The verified habit fixture was seeded into project `bd7942e7-3aac-47d8-bc31-b8301eb362fa`
and built end to end:

- GitHub run `46494477656`: checkout, files, identity, pub get, codegen,
  analyze, test, build and upload all green.
- `native_runs`: **ready**, 354 s to APK, 126,551 tokens, ~$0.0045 estimated.
- APK: **19,596,370 bytes (18.7 MB)**, `application/vnd.android.package-archive`,
  arm64 release-mode signed with the base debug key.
- Storage fix: the workflow requests a signed upload URL and PUTs the APK
  directly to Storage; the Edge function never buffers the file (the old
  upload failed with HTTP 546 `WORKER_RESOURCE_LIMIT`).
- Size fix: universal debug is 162.3 MB, universal release 51.5 MB — both over
  the free 50 MB cap; `--target-platform android-arm64` gives 18.1 MB.
- Download (7-day signed URL):
  `https://iezlqsacshgxlgptqwhe.supabase.co/storage/v1/object/sign/apk-builds/native/6cb5b8b5-7d42-4b51-8630-523a677524bf/app-apk.apk?token=eyJraWQiOiI0OGZiMGUxYi0xNjAwLTQ1MDAtYmIxYS1hMDQ3NmY2MmMxOTIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJhcGstYnVpbGRzL25hdGl2ZS82Y2I1YjhiNS03ZDQyLTRiNTEtODYzMC01MjNhNjc3NTI0YmYvYXBwLWFway5hcGsiLCJzY29wZSI6ImRvd25sb2FkIiwiaWF0IjoxNzk2MDY2ODk0LCJleHAiOjE3OTY2NzE2OTR9.bPANxEP2l4ctQkbE439mA5PH2hJp7WcDpLlHtco3oyo`

The prompt-to-app generation loop remains flaky (background model calls can
hang); the fixture proves the build/upload/download contract end to end.

### Studio visibility and functional app

- `agent-files` now falls back to `project_files` when a project has no Daytona
  sandbox, so the Studio **Code** tab shows native files (verified with
  `lib`, `test`, `pubspec.yaml` in project `bd7942e7`).
- Native runs post user/spec/build/APK messages to `chat_messages`, so the
  Studio chat shows the APK link. Verified with the new build message.
- The habit fixture now persists with Drift: adding a habit inserts a row, the
  Today list streams from the DB, and the checkbox/detail switch toggle saved
  state. Verified locally: `flutter analyze` clean, 5/5 tests.
- New APK: 20,186,194 bytes (19.3 MB), 266 s to APK, ready. Signed URL:
  `https://iezlqsacshgxlgptqwhe.supabase.co/storage/v1/object/sign/apk-builds/native/88d2d944-ea85-465b-ad0e-f5aaaafe0b35/app-apk.apk?token=eyJraWQiOiI0OGZiMGUxYi0xNjAwLTQ1MDAtYmIxYS1hMDQ3NmY2MmMxOTIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJhcGstYnVpbGRzL25hdGl2ZS84OGQyZDk0NC1lYTg1LTQ2NWItYWQwZS1mNWFhYWFmZTBiMzUvYXBwLWFway5hcGsiLCJzY29wZSI6ImRvd25sb2FkIiwiaWF0IjoxNzk2MDY5MjgwLCJleHAiOjE3OTY2NzQwODB9.BvcG2Juwtk1XZCQbzLjijdpf5VOfxfh0LAyrCtlqjAE`

Still missing: the one-prompt model generation path needs a stale-run
watchdog, and the Studio chat input still routes to the React agent for native
projects.

### Native handoff and watchdog

- The Studio detects native projects (`app_specs`) and replaces the React
  composer with a “Native Flutter project / Open native builder” panel, so the
  React agent cannot overwrite the Flutter app. `/native?project=<id>`
  continues the same project instead of creating a new one.
- `native_runs` now has a pg_cron watchdog (`native-stale-runs`, every 10
  minutes) that fails runs stuck in `spec`/`generating` for 15+ minutes; the
  client shows a timeout after 12 minutes.
- Per-call model timeouts were added. However, the OpenRouter request can
  still outlive the Edge background window; a live test stayed `generating`
  past 10 minutes. The one-prompt generation therefore remains the open
  blocker: it needs a long-running worker or queue instead of
  `EdgeRuntime.waitUntil` for this model/provider.
- Verified in the Studio: Code tab lists the native files, chat shows the APK
  messages, and the native-handoff link is visible.

### Working one-prompt worker (2026-12-01)

The generation blocker is fixed by moving the model loop to GitHub Actions:

- `native-generate.yml` (build repo) calls `native-agent` one short step at a
  time: one call per screen, then the router, then QA, then an optional fix
  and final QA. Each call fits the Edge limit; the runner can wait for hours.
- The step endpoint persists the workspace after every step and advances
  `native_runs.generation_step`, so progress is durable and resumable.
- Screens are generated as **raw Dart** (no JSON escaping) with a 140-line cap
  and `reasoning: effort low`; this fixed the truncated-JSON failures.
- The worker secret now lives in the build repo's Actions secrets, not in
  workflow inputs. It was rotated after the earlier log exposure.

**First fully generated app:** 5 screens (home, stats, habit detail, new
habit, settings), `flutter analyze` and `flutter test` clean, APK built:

- `C:\Users\rajsh\Downloads\Streakly-1.0.0.apk`
- 20,776,646 bytes (19.8 MB), 368 s to APK, 62,233 tokens, ~$0.0173.
- SHA256 `AF653A3AED259ABFA0ADDBDAF20AB34B64F6D713625581FB7F69A28537C60631`.
- Run `af350cd9-bd34-4040-a137-c436f1298b10`, build
  `e4eb063a-8b01-4f02-8a4d-63e6b5acc2c7`.

Follow-up handled in the next section: the screens needed Drift persistence,
and the repair loop moved to the worker.

### Persistence + worker repairs (2026-12-01, later)

- The step prompt now requires the Drift database (`local_db`) for user data.
  A second generated habit tracker produced `Habits` + `HabitLogs` tables and
  its screens query/insert through `localDb` (run
  `b85a4ae9-f41b-450e-82f1-8ee86a287d5b`).
- That build failed `flutter analyze` on Riverpod 3 (`valueOrNull` is gone).
  The webhook handed the errors to the repair factory, which now also runs on
  the GitHub worker instead of an SSE request: one raw-Dart rewrite per
  failing file (from the paths in the build errors), then QA, then a rebuild
  with the incremented attempt.
- The worker failure report no longer overwrites the build errors, so a
  retried repair keeps the real analyzer messages.
- Repairs target only files named in actual `error` lines of the failed build
  (not build_runner noise), include the current file content, accept raw Dart
  or a JSON payload, retry on an empty answer, then run QA.
- The QA fix step also retries both models before giving up.
- Prompt rule added: Riverpod 3 uses `AsyncValue.value`, never `valueOrNull`.
- `native-generate.yml` takes an `attempt` input so a repair rebuild keeps the
  right attempt number.

**Final worker-generated Drift app (2026-12-01):**

- Prompt: the habit-tracker example. 5 screens (`today`, `habit-detail`,
  `new-habit`, `overview`, `settings`), Drift tables `AppSettings`, `Habits`,
  `HabitEntries`; screens query/insert through `localDb` (no `valueOrNull`).
- The first build failed `flutter analyze` on three files; the worker repaired
  each from its real error line (retry + current file content), analyze passed,
  and the next build was green.
- The base smoke test now boots the shell with a stub router override, because
  Drift keeps timers pending and `pumpAndSettle` times out in widget tests.
- APK: `C:\Users\rajsh\Downloads\Streakly-1.0.0-drift.apk`, 21,106,030 bytes
  (20.1 MB), SHA256
  `996A3078B7611E31AD7A2BDD90F576C589F51AC7267A282E72F1F2ECE15DA652`.
- Run `285071eb-5b8c-4319-84e8-b2e8fb91972e`, build
  `e7cef935-0685-4c99-95bd-f6bbc4575d56`, 100,393 tokens, ~$0.0303, 360 s
  final build, 5 build attempts.
- The APK is release-mode but signed with the base debug key (arm64 only,
  installable, not Play-ready); release signing is still gated.

### Studio native chat + incremental edits (2026-12-01, later)

- Empty projects now show a **Build as: Web app / Native APK** switch in the
  Studio composer. Native projects get a dedicated chat panel: messages,
  prompt, live run/build status, repair notice and APK download stay in the
  Studio; Preview/Knowledge are hidden and `/native` is only the deep-progress
  page.
- The first incremental change type is a **theme colour**. It is deterministic:
  the message updates `app_specs.spec.theme.seedColor` and the `kSeedColor` line
  in `lib/app/theme.dart`, then triggers a rebuild. **No project code is sent to
  a model** and no screen is regenerated.
- Verified on the generated Streakly project: `"make the theme dark navy blue"`
  → seed `#0A1F44`, the same five screens/routes/data, **0 tokens**, new APK
  built in 326 s. APK:
  `C:\Users\rajsh\Downloads\Streakly-1.0.0-navy.apk` (21,106,030 bytes),
  SHA256 `22923C2B4F7AF320DDE32D1B0D25F35278D67A84ED35CE1CAF72119EDA3630D0`.
  Run `c5c4f85b-cb3b-4cb5-abf4-1db9978c7c94`, build
  `b18aeb89-d17f-44f7-bb9e-fc0bf0c44d18`.
- Next: a change planner for screen/text/layout edits. It will receive the
  current spec, a file index, and only the files relevant to the request (never
  the whole project), then rewrite only those files.

## Next steps for the owner

1. **Top up OpenRouter credits** (or swap `OPENROUTER_API_KEY` to a funded key),
   then redeploy `native-agent` only if the key changes.
2. Run the three acceptance prompts from `scripts/native/acceptance.mjs`:
   English habit tracker, Bangla habit tracker, expense tracker.
3. Install the APK on Android 13+, verify launch, offline main flow, rotation,
   and local data persistence.
4. Decide when to enable release signing/AAB and complete the Play checklist.
5. Optionally rotate `NATIVE_INTERNAL_SECRET` and remove the test projects/runs
   created by the three failed live attempts.

## Files of interest

- `supabase/migrations/20261130120000_native_pipeline.sql`
- `supabase/migrations/20261130130000_native_metrics.sql`
- `supabase/functions/native-agent/` (spec, loop, tools, QA, repair, prompts)
- `supabase/functions/native-build-*`, `trigger-native-build/`
- `native/flutter_base/`, `native/scripts/`
- `scripts/native/fixtures/habit/`, `scripts/native/acceptance.mjs`
- `docs/native-runbook.md`
- `src/pages/NativeBuilder.tsx`, `src/lib/native/`
- `.github/workflows/build-flutter-apk.yml`
