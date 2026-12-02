-- Phase 3: user-provided Supabase connections.
-- Public metadata is readable by its owner. The provisioning secret (PAT,
-- service role or DB URL) lives in a separate table with NO client policies;
-- only the service role can read it.

create table if not exists public.supabase_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_ref text not null,
  project_url text not null,
  anon_key text not null,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, project_ref)
);

alter table public.supabase_connections enable row level security;

drop policy if exists "supabase_connections_select_own" on public.supabase_connections;
create policy "supabase_connections_select_own" on public.supabase_connections
  for select using (auth.uid() = user_id);

drop policy if exists "supabase_connections_insert_own" on public.supabase_connections;
create policy "supabase_connections_insert_own" on public.supabase_connections
  for insert with check (auth.uid() = user_id);

drop policy if exists "supabase_connections_update_own" on public.supabase_connections;
create policy "supabase_connections_update_own" on public.supabase_connections
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "supabase_connections_delete_own" on public.supabase_connections;
create policy "supabase_connections_delete_own" on public.supabase_connections
  for delete using (auth.uid() = user_id);

-- Server-only secret. RLS is enabled with no policies: anon/authenticated
-- clients can never read or write it; the Edge function uses service_role.
create table if not exists public.supabase_connection_secrets (
  connection_id uuid primary key references public.supabase_connections(id) on delete cascade,
  secret_kind text not null check (secret_kind in ('pat', 'service_role', 'database_url')),
  encrypted_secret text not null,
  updated_at timestamptz not null default now()
);

alter table public.supabase_connection_secrets enable row level security;
