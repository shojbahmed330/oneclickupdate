# Database migrations

Supabase does not run migrations automatically just because SQL files are in
GitHub. A migration runs when one of these happens:

1. you run `supabase db push` manually, or
2. the `Supabase migrations` GitHub Actions workflow is started manually, or
3. the Supabase GitHub integration is connected and configured to deploy.

## Current state

All 88 repo migrations are stamped in
`supabase_migrations.schema_migrations` for project
`iezlqsacshgxlgptqwhe`. `supabase db push` will only apply **new** files.

The 8 May baseline dump files (`20260508221845` .. `20260508225749`) are
stamped as applied because their schema already exists in this database.
Never run them manually on this project.

## Manual push

```bash
npx supabase login
npx supabase link --project-ref iezlqsacshgxlgptqwhe
npx supabase db push
```

`link` asks for the database password. Do not paste the password into chat or
commit it.

## GitHub Actions (manual)

The workflow is `.github/workflows/supabase-migrations.yml`.

Add these repository secrets in GitHub → Settings → Secrets and variables →
Actions:

- `SUPABASE_ACCESS_TOKEN` — a scoped Supabase access token with database /
  migrations read-write access
- `SUPABASE_DB_PASSWORD` — the project database password

Then open **Actions → Supabase migrations → Run workflow**, type `migrate`,
and run. It is manual on purpose; there is no automatic write on every push.

## Adding a migration

1. Create `supabase/migrations/<timestamp>_<name>.sql`.
2. Use `if not exists` / idempotent SQL where possible.
3. Test on a branch or a staging project first.
4. Run the workflow or `supabase db push`.

Do not edit migration files that are already applied; add a new one instead.
