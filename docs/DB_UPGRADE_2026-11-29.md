# Database upgrade — 2026-11-29

Project: `iezlqsacshgxlgptqwhe` (Supabase, region `ap-northeast-1`)
Source code: `shojbahmed330/oneclickupdate`

## Before

- 51 migrations applied, last one on 8 May 2026 21:15 UTC.
- Schema matched the 8 May code state.
- Data present: 4 auth users, 4 profiles, 18 projects, 119 project files,
  58 chat messages, 234 agent runs, 13 app builds, 2 orders, 1 project error.
- 17 old Edge Functions (`ai-agent`, `ai-agent-v2`, `build-files`, ...).

## What was applied

All 35 migrations from `20260509002933` through `20260517045051` were applied
on 2026-11-29 in five batches.

`20260509002933` was applied as a **safe variant**:

- kept: `chat_messages.parts`, `daytona_workspaces`, its RLS policies,
  indexes and trigger, dropping the two legacy agent-version functions.
- skipped: `TRUNCATE` of `chat_messages`, `project_files`, `app_builds`,
  `projects`; `DROP TABLE project_error_history`; `DELETE` of the
  `prefer_agent_v2` feature flag.

The other 34 migrations were applied unchanged.

## Result

New tables include:

- `daytona_workspaces`
- `user_github_connections`, `project_github_links`
- `project_publish_configs`, `user_keystores`, `app_branding`
- `project_checkpoints`, `daytona_warm_pool`, `background_tasks`
- `design_references`, `agent_secret_requests`, `connector_proposals`

New columns include:

- `chat_messages.parts`
- `payment_methods.provider`
- `orders.nowpayments_invoice_id`, `orders.nowpayments_payment_id`,
  `orders.payment_url`
- `app_settings.usdt_to_bdt_rate`

Data after the upgrade is unchanged:

- 4 auth users, 4 profiles, 18 projects, 119 project files, 58 chat messages,
  234 agent runs, 2 orders.
- `project_error_history` still exists with 1 row (kept on purpose).
- The `prefer_agent_v2` feature flag row was kept (not deleted).

## Backup

A logical in-database backup was created before the upgrade:

- schema `backup_pre_upgrade`
- one table per `public` table
- `backup_pre_upgrade.auth_users`
- `backup_pre_upgrade.schema_migrations`

Drop the schema only after the app has been verified:

```sql
drop schema if exists backup_pre_upgrade cascade;
```

## Important

- The live `supabase_migrations.schema_migrations` versions differ by a few
  seconds from the filenames in this repo. Do **not** run `supabase db push`
  against this project without reconciling/repairing the history first; it
  will try to re-apply old migrations.
- The 8 May baseline dump files (`20260508221845` .. `20260508225749`) must
  never be run on this project. They are a snapshot of this database and
  would duplicate tables, types and functions.
- Two live migrations are not in this repo:
  `20260508211140` (admin analytics function) and
  `20260508211559` (admin function grants). They are already applied; copy
  them from the dashboard if a full history export is needed.

## Edge Functions

All 36 functions from `supabase/functions/` were deployed on 2026-11-29 and
are ACTIVE (versions 1 for the new functions).

Two source files had a broken import from an earlier auto-edit and were fixed
before deployment:

- `supabase/functions/supabase-link-project/index.ts`
- `supabase/functions/supabase-oauth-callback/index.ts`

The old 17 functions (`ai-agent`, `ai-agent-v2`, `plan-chat`, `heal-claude`,
`visual-review`, ...) are still deployed. They are no longer used by this
codebase and can be removed later if desired; they were left untouched.

Missing Edge Function secrets (features stay disabled until added):

- `DAYTONA_*` — sandbox/preview/build runner
- `GITHUB_OAUTH_*` — GitHub sign-in and project push
- `NOWPAYMENTS_*` — crypto payments
- `SENTRY_*` — error reporting
- `KEYSTORE_ENCRYPTION_KEY` — APK signing/keystore encryption

Existing secrets already present include `LOVABLE_API_KEY`,
`OPENROUTER_API_KEY`, `GITHUB_BUILD_PAT`, `GITHUB_BUILD_REPO`,
`GITHUB_WEBHOOK_SECRET`, `SBOAUTH_*`, `TAVILY_API_KEY` and `INNGEST_*`.

A temporary scoped Supabase access token (`opencode-temp-20261129`) was used
only for this deployment and was deleted immediately afterwards.
