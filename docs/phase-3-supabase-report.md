# Phase 3 — Supabase connector (user-provided project)

**Date:** 2026-12-02
**Status:** connector foundation started; live provisioning not run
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

### Per-app schema + RLS generator

`supabase/functions/native-agent/supabaseSchema.ts`

- profiles + `handle_new_user` trigger;
- one table per AppSpec data model;
- owner-based RLS policies on every table;
- avatars bucket;
- identifier validation. Tests: **4/4 pass**.

Full native-agent suite: **95 passed, 0 failed**.

## 3. Decision needed: how the connector authenticates

The connector cannot run migrations with only the anon key. Pick one:

| Option | UX | Security | What we store |
| --- | --- | --- | --- |
| Supabase PAT (recommended for v1) | user pastes a project-scoped token | encrypted server-side, revocable | encrypted PAT |
| Service role + DB URL/password | more fields, technical | encrypted server-side | encrypted DB URL |
| Manual SQL (no secret) | user runs SQL in dashboard | safest, but not automatic | nothing |

For v1 the PAT route is the fastest: user creates a **scoped Supabase access
token**, pastes it once, we validate the project and run migrations through the
Management API. The token is encrypted with `CONNECTOR_ENCRYPTION_KEY` and is
never returned to the client.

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

- apply the connection migration to the platform database;
- connector Edge function (save/list/validate) and Studio UI;
- per-app schema provisioning into a real connected project;
- RLS integration test with two auth users;
- generated app wiring (`--dart-define` + schema header);
- sync/draft policy and per-app deletion/export.
