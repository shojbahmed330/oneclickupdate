# OneClick Studio

AI-powered app builder: plan, generate, edit and preview full-stack apps from a
chat, with Supabase as the backend and Daytona as the sandbox provider.

## Stack

- React 18 + Vite + TypeScript + Tailwind
- Supabase (Postgres, Auth, Storage, Realtime, Edge Functions)
- AI SDK / OpenRouter / Lovable AI gateway

## Local setup

```bash
bun install
cp .env.example .env   # then fill in the values
bun run dev
```

Required `.env` values:

```env
VITE_SUPABASE_PROJECT_ID="your-project-ref"
VITE_SUPABASE_PUBLISHABLE_KEY="your-anon-key"
VITE_SUPABASE_URL="https://your-project-ref.supabase.co"
```

The publishable/anon key is public by design. Never put a service-role key in
this file or in any `VITE_*` variable.

## Build

```bash
bun run build
```

## Edge Functions

Deploy from the project root after `npx supabase login`:

```bash
npx supabase functions deploy --use-api --project-ref <project-ref> --yes
```

## Database

The live project is `iezlqsacshgxlgptqwhe`. See
[`docs/DB_UPGRADE_2026-11-29.md`](docs/DB_UPGRADE_2026-11-29.md) for the
migration history and the safety notes.

Do not run the 8 May baseline dump files against this project; they are a
snapshot of the live database.

## Optional integrations

These features need extra Edge Function secrets and stay disabled until the
corresponding keys are added:

- Daytona — configured (`DAYTONA_API_KEY`, `DAYTONA_API_URL`,
  `DAYTONA_SNAPSHOT=lovable-base-v1`); optional tuning via `DAYTONA_*`
- GitHub OAuth (`GITHUB_OAUTH_*`) — push generated projects to GitHub
- NowPayments (`NOWPAYMENTS_*`) — crypto payments
- Sentry (`SENTRY_*`) — error tracking
- Keystore (`KEYSTORE_ENCRYPTION_KEY`) — APK signing
