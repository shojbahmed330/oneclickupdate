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
