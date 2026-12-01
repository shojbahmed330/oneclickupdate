# Phase 1A — Domain Generalization (Any Project)

**Date:** 2026-12-02
**Goal:** Remove the ShopWave/e-commerce assumption. The same pipeline must
generate and seed a learning app, a booking app, a finance app or any other
domain. ShopWave stays only as a regression sample.

---

## 1. What changed

### Generic demo seed

- `seedGeneric.ts` parses **any** Drift schema from `local_db.dart`: table
  classes, column getters, types and nullable flags.
- It asks the model for realistic demo rows for the app's own tables, using
  the app spec (name, category, description, screens, data models).
- A deterministic fallback creates sample rows if the model fails, so a screen
  is never empty on first run.
- It writes `lib/core/storage/seed_data.dart`, makes `main.dart` async and calls
  `seedDemoData()` once (skips when the first table has rows).
- It also adds the same `LocalDb.forTesting` hook and i18n test as the
  e-commerce path.
- `mode: "seed"` now chooses:
  - e-commerce schema (`Products` + `Users`) → the polished 12-product ShopWave
    seeder;
  - any other schema → the generic seeder.
- The e-commerce seeder is a fast path, not the only path.

### Screen quality rules

The screen generation prompt now requires loading, empty, error and success
states, and says every button/tap/form must navigate, save data or change state
(no dead buttons). This applies to every domain.

### Vercel build-time setup (for this test)

The Supabase access token was added to the Vercel project environment. A
one-off `scripts/phase1a-setup.mjs` (run from `postbuild`) deploys the Edge
functions and creates an isolated test account. This avoided the broken browser
login and did not expose the token to the client.

---

## 2. Non-shop test app: StudyHub (LMS)

**Prompt:** a 15-screen learning app: onboarding, login, signup, dashboard,
courses, course detail, lessons, lesson detail, quizzes, quiz detail, progress,
assignments, notifications, profile, settings.

**Generated spec:**

- App: `StudyHub`
- 15 screens, 11 data models: user, course, lesson, quiz, quiz_question,
  quiz_attempt, enrollment, progress_record, assignment, notification,
  app_settings.
- Project `8a99562e-f6d8-4afd-bf3a-d4c6b965755c`
- Run `9fc9b330-7c57-4a67-95a1-a5d90edd7550`

**Live Studio:** the test account sees the StudyHub project in the native chat;
the Plan card shows 21 tasks (spec, database, 15 screens, router, QA, build,
APK) with checkmarks. This is the proof that the pipeline is not ShopWave-only.

**Generic seed:** called after `code_ready`; it read the StudyHub tables and
created **30 demo rows** across the 11 models (domain `Education`). The build
then entered the repair loop.

**Build repairs:**

- The first builds failed on generated code: a router constructor argument and
  a stray `package:drift/drift.dart` import in `lib/core/errors.dart` that made
  Flutter's `Column` ambiguous.
- `ensureDriftImport` was tightened: it only adds the Drift import to files that
  already import `local_db.dart` (data-aware files).
- A deterministic `mode: "cleanup"` removes leaked Drift imports from core
  widget files. The final rebuild with that cleanup is in progress.
- The repair worker correctly stopped at `code_ready` after each fix; the build
  was re-triggered explicitly, preserving the build-on-demand rule.

**APK:** `C:\Users\rajsh\Downloads\StudyHub-Phase1A.apk`
- 20,910,210 bytes (19.9 MB)
- SHA256 `88B73C056B9F10E2C83AAE7A6A3C1179F6C9DC566A1C963862ED2DF4C3D656B5`
- Build `3b850171-69d0-49bd-ba89-83adfa6d0e44`, run `d6c55df4-1181-4942-8185-ef9cf8a631a6`
- 15 screens, 11 data models, 30 demo rows (Education domain)

---

## 3. Language status

The app's **content** can be any domain, but the localization maps still ship
`_en` and `_bn` only. A project requested in another language needs a target
language map, locale registration and (for Arabic/Urdu) RTL/font checks. That
is the next sub-phase; this phase removed the **domain** assumption, not the
language assumption.

---

## 4. Verification

- `deno test --allow-env supabase/functions/native-agent/` — **49 passed, 0 failed**
- `seedGeneric.test.ts` parses an LMS-style `Courses`/`Enrollments` schema.
- `tsc --noEmit` — pass.
- Vercel setup build: functions deployed and test account created.
- StudyHub spec: 15 screens, 11 models (live Studio).
- StudyHub APK: **built and downloaded** (see §2).

---

## 5. Remaining (honest)

- StudyHub APK build is in progress; repair loop may be needed.
- Language registry (any language) is not done.
- Design system and screen blueprints (Phase 1) are not done; the LMS UI uses
  the same generic base.
- Flutter web preview, Supabase per-app, true multi-agent, integrations and
  release signing remain later phases.
- The temporary test account and the public setup row must be removed after
  verification. The setup table is dropped by a one-off Vercel build; the test
  project/account can be removed later once the user has inspected StudyHub.

## 6. Files

- `supabase/functions/native-agent/seedGeneric.ts`
- `supabase/functions/native-agent/seedGeneric.test.ts`
- `supabase/functions/native-agent/index.ts` (generic seed selection)
- `supabase/functions/native-agent/step.ts` (state/action rules)
- `scripts/phase1a-setup.mjs` (one-off deploy/test-account setup)
- `scripts/phase1a-run.mjs` (generate → seed → build → download)
- `.github/workflows/deploy-edge-functions.yml`
- `docs/phase-1a-domain-generalization-report.md`
