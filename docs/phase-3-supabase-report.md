# Phase 3 — Supabase per-app (started)

**Date:** 2026-12-02
**Status:** schema + RLS generator done; live provisioning pending credentials
**Phone check:** device visible to Windows, but adb reports offline/unauthorized

---

## 1. What is implemented

`supabase/functions/native-agent/supabaseSchema.ts` is a pure, deterministic
generator for a new per-app Supabase project:

- `public.profiles` tied to `auth.users` with a `handle_new_user` trigger;
- one table per `AppSpec.dataModels` entry;
- every table has `id`, `user_id`, `created_at`, `updated_at`;
- row-level security enabled on every table;
- select/insert/update/delete policies scoped to `auth.uid() = user_id`;
- an `avatars` storage bucket;
- no service-role key in the SQL or output;
- identifier validation (table/column names must be lowercase snake_case).

Example output:

```sql
create table if not exists public."orders" (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  total numeric not null,
  status text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public."orders" enable row level security;
create policy "orders_select_own" on public."orders"
  for select using (auth.uid() = user_id);
-- insert/update/delete policies follow
```

Tests (`supabaseSchema.test.ts`): **4/4 pass**; full native-agent suite is
**91 passed, 0 failed**.

## 2. What is not done (blocked)

Live provisioning needs both:

1. a Supabase Management API access token (one-time, for this task);
2. explicit approval to write to the platform database / create a project.

The standing rules require stopping before database writes and never storing
or reusing the token. No project was created and no database was written in
this step.

Remaining implementation for the phase:

- provisioning client (create project, wait for healthy, run SQL, create
  buckets, fetch anon key);
- store only `project_ref`, URL and anon key in the builder database;
- per-app `SUPABASE_URL` + anon key via `--dart-define` in the Flutter build;
- RLS integration test: user A cannot read user B's rows;
- auth screens/session/profile row wiring in generated apps;
- local Drift draft fallback and sync policy;
- deletion/export per app.

## 3. Phone / runtime QA status

The phone appears in Windows as:

- `TECNO SPARK 40 Pro` (WPD)
- `ADB Interface` (USB device)

But `adb devices` shows no serial or `offline`, so installation is not
possible yet. Steps on the phone:

1. Settings → About phone → tap **Build number** 7 times.
2. Developer options → **USB debugging** ON.
3. Connect with **File transfer / MTP** (not charging only).
4. Accept the **Allow USB debugging?** prompt; tick “Always allow”.
5. If no prompt appears: Developer options → **Revoke USB debugging
   authorizations**, reconnect.
6. Then from the PC:
   `adb kill-server; adb start-server; adb devices -l`.

Once the device is `device` (not `offline`), run:

```powershell
node scripts/runtime-qa.mjs `
  --apk "C:\Users\rajsh\Downloads\StudyHub-DesignSystem.apk" `
  --package com.oneclickstudio.studyhub `
  --out docs/runtime-qa `
  --steps scripts/runtime-qa.studyhub.json
```

## 4. Decisions needed

- USB debugging authorization for the phone.
- Supabase access token + permission for the provisioning write.
- Confirm one-project-per-app is the chosen model (recommended) rather than
  one shared project with schema-per-app.
