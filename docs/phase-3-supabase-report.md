# Phase 3 — Supabase connector (user-provided project)

**Date:** 2026-12-02
**Status:** connector live (validate/save/list); real project connection pending user input
**Architecture correction:** OneClick does **not** create Supabase projects.
The user connects their own Supabase project and every generated app writes
there.

---

## 1. Corrected model

```
User's Supabase project
  └── app_<projectId> schema  (one schema per generated app)
        ├── tables + RLS (owner_id = auth.uid())
        ├── storage bucket(s)
        └── generated app uses SUPABASE_URL + anon key + db schema
```

- One connection row per user/workspace; many apps share it.
- Auth users belong to the user's Supabase project (shared across their apps,
  by their choice).
- The provisioning secret (PAT / service role / DB URL) is encrypted and
  server-only; the app only receives the URL + anon key.
- No platform-owned project, so the free-project limit is irrelevant.

## 2. What is implemented

### Connection metadata migration

`supabase/migrations/20261202010000_supabase_connections.sql`

- `supabase_connections`: owner-visible metadata
  (`project_ref`, `project_url`, `anon_key`, status).
- `supabase_connection_secrets`: encrypted provisioning secret, RLS enabled
  with **no client policies** (service role only).
- RLS: select/insert/update/delete only the owner's connection.
- **Not applied to the live database yet.**

### Connection validation

`supabase/functions/native-agent/supabaseConnector.ts`

- normalizes `https://<ref>.supabase.co` URLs;
- extracts the project ref;
- validates `/auth/v1/health` and `/rest/v1/` with the anon key;
- never stores or logs keys.
- Tests: **4/4 pass**.

### Live connector (deployed)

- Migration `20261202010000_supabase_connections.sql` applied to the platform
  database (additive tables + RLS; no user data touched).
- `CONNECTOR_ENCRYPTION_KEY` (32-byte AES-GCM key) set as an Edge secret.
- `supabase-connect` Edge function deployed from
  `supabase/functions/supabase-connect/`:
  - `validate` — checks the project URL + anon key;
  - `save` — validates anon key + PAT, encrypts the PAT, stores metadata and
    the secret in the service-role-only table;
  - `list` / `delete` — owner-scoped.
- Studio page `src/pages/SupabaseConnector.tsx` at `/connectors/supabase`,
  linked from Profile → Security.
- Live UI test after deploy: the page loads, `Test connection` with the
  platform URL + anon key shows **“Connection works — Project
  iezlqsacshgxlgptqwhe responded.”** No connection was saved from the UI.

### First real user connection (verified)

A connection was saved from the Studio page:

- `project_ref ewbyivvbdthwqxijvwwi`, status `active`, `secret_kind pat`;
- secret starts with `v1.` (AES-GCM), length 100, and contains no plaintext
  `sbp_` prefix;
- the project's `/auth/v1/health` and `/auth/v1/settings` both return **200**;
- the connection row and its secret exist, owner-scoped.

No schema or table has been written to the user's project yet. That is the
next explicit step.
- Live smoke test with the deployed function:
  - `validate` → `200 {"ok":true,"projectRef":"iezlqsacshgxlgptqwhe"}`
  - `save` with an invalid PAT → `400 {"error":"pat_forbidden"}` (no row)
  - `save` → `200` with a connection id; `list` → 1; `delete` → 200;
    final `list` → 0;
  - database check after cleanup:
    `connections=0, secrets=0`.
- No platform-owned Supabase project was created; the free-limit issue is gone.

### Per-app schema + RLS generator

`supabase/functions/native-agent/supabaseSchema.ts`

- profiles + `handle_new_user` trigger;
- one table per AppSpec data model;
- owner-based RLS policies on every table;
- avatars bucket;
- identifier validation. Tests: **4/4 pass**.

Full native-agent suite: **101 passed, 0 failed** (connector, PAT and crypto
tests included).

## 3. Connector credentials

The chosen model is the **PAT connector**:

- the user pastes a project/org-scoped Supabase access token once;
- the token is encrypted with `CONNECTOR_ENCRYPTION_KEY` (AES-GCM) and stored
  in `supabase_connection_secrets`, which has no client RLS policies;
- the connector validates the token against the Management API before saving;
- the app only receives the project URL + anon key;
- revoking the PAT in Supabase stops provisioning without deleting data.

## 4. Phone runtime QA

TECNO KM6 (`1478238576010453`) run on 2026-12-02:

- install (after removing the older signature), launch, tap `Get started`,
  tap `Sign in`;
- **0 logcat fatal errors**;
- 3 screenshots in `docs/runtime-qa/`;
- report JSON `docs/runtime-qa/runtime-qa.json`.

Onboarding, signup and login render correctly in dark mode at 1080×2400.
Form submission + dashboard/courses automation is the next QA slice.

## 5. Not done

- a real connection saved by a user (needs their project URL, anon key and PAT);
- per-app schema provisioning into the connected project;
- RLS integration test with two auth users in that project;
- generated app wiring (`--dart-define` + schema header);
- sync/draft policy and per-app deletion/export.

### StudyHub schema applied to the connected project

The server-side provision action used the stored PAT (decrypted only inside the
Edge function) and applied the StudyHub AppSpec schema to
ewbyivvbdthwqxijvwwi.

- result: 200 {"ok":true,"projectRef":"ewbyivvbdthwqxijvwwi","applied":true}
- tables present (singular spec names): profiles, user_profile, course,
  lesson, enrollment, progress_record, quiz, quiz_question,
  quiz_attempt, ssignment, 
otification;
- anon read on every table: **200** (RLS, empty);
- anon write to course: **401** (blocked);
- mailer_autoconfirm=false; signups are enabled.
- the temporary connector admin secret was deleted after provisioning.

No two-user RLS test has run yet; it needs two confirmed auth users.

## 6. Native cloud mode (connected project, 2026-12-02)

The native generator now reads `project_supabase_links` before generating. When
the linked project exists and the AppSpec needs accounts or Supabase storage:

- the spec is upgraded to `auth: "supabase"` and its models to
  `storage: "supabase"`;
- `supabaseCloud.ts` provisions the schema with the user's OAuth access token
  (`getValidAccessToken`), never with a service-role key;
- every app gets its own table prefix (`app_<project8>_`) so several apps can
  share one Supabase project;
- tables, RLS policies (`auth.uid() = user_id`), grants to `authenticated` and
  indexes are generated deterministically from the AppSpec;
- the generated app gets `cloud_config.dart`, `cloud_auth.dart`,
  `cloud_store.dart`, `supabase_flutter` and a Supabase-initialising
  `main.dart`. The public anon key is written there; the PAT/service-role key
  never is;
- `lib/main.dart` initialises Supabase only when `isCloudConfigured`;
- the APK base now declares `android.permission.INTERNET`;
- a paused project returns: "The connected Supabase project is paused. Restore
  it in the Supabase dashboard, then retry."

### Verification

- Deno native-agent tests: **110 passed, 0 failed** (was 101; 9 new schema,
  cloud-base and connector-file protection tests).
- `npx tsc --noEmit`: **pass**.
- Web tests: **6 passed / 0 failed** (run from the real `F:\OpenCode` path; the
  `C:\dev` junction breaks Vitest path resolution).
- Cloud Flutter base: `flutter pub get`, `build_runner`, `flutter analyze` (only
  one pre-existing info) and `flutter test`: **38 passed, 150 skipped**.
- Live cloud schema applied to the Phase-3 test project
  `ewbyivvbdthwqxijvwwi` with the stored PAT:
  `{"ok":true,"cloud":true,"tables":["app_c10d0000_task","app_c10d0000_note"]}`.
- Live two-user RLS test on `app_c10d0000_task`:
  `{"crossUserRows":0,"ownRows":1,"anonStatus":200,"cleanedUp":true}`.

### Test-connection blocker (not the end-user flow)

The OAuth connection used for this test belongs to the **platform admin's test
Supabase account** (`shojbahmed330's Org`), not an end user. Its project
**AndroidAPK** (`ajgrlnqzwwdliaelvgoq`) is currently **INACTIVE/paused**.
Supabase refuses to restore it because that admin account already has two
active free projects.

This only blocks re-running the live test against that admin project. In the
product, every user connects **their own** Supabase account through OAuth.
Generation reads `project_supabase_links.user_id` and calls
`getValidAccessToken(admin, link.userId)`; it never falls back to the admin or
platform project. A user with a healthy own project is not affected.

To repeat the admin test, restore AndroidAPK or point the test at another
healthy project. Never ask an end user to restore the admin's project.

### Files

- `supabase/functions/native-agent/supabaseCloud.ts` (new)
- `supabase/functions/native-agent/supabaseSchema.ts` (cloud prefix + SQL)
- `supabase/functions/native-agent/prompts/flutter.ts` (cloud prompt contract)
- `supabase/functions/native-agent/step.ts` (cloud step 0 + CloudStore prompt)
- `supabase/functions/native-agent/index.ts` (generate/step/repair/cloud action)
- `supabase/functions/supabase-connect/index.ts` (cloud provision + RLS verify)
- `native/flutter_base/android/app/src/main/AndroidManifest.xml`
- `src/lib/native/api.ts` (show the server message on a failed run)
