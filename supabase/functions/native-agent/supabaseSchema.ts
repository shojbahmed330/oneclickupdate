// Supabase per-app schema + RLS generator. Pure and deterministic: it never
// calls Supabase. The provisioning function applies this SQL to a new project.

import type { AppSpec } from "../_shared/nativeTypes.ts";

const IDENTIFIER = /^[a-z][a-z0-9_]*$/;

const TYPE_MAP: Record<string, string> = {
  text: "text",
  string: "text",
  integer: "integer",
  int: "integer",
  number: "numeric",
  real: "double precision",
  double: "double precision",
  boolean: "boolean",
  bool: "boolean",
  datetime: "timestamptz",
  date: "date",
  json: "jsonb",
  jsonb: "jsonb",
  uuid: "uuid",
};

export type SqlTable = {
  name: string;
  columns: Array<{ name: string; type: string; required: boolean }>;
};

function quoteIdent(value: string): string {
  if (!IDENTIFIER.test(value)) {
    throw new Error(`invalid SQL identifier: ${value}`);
  }
  return `"${value}"`;
}

function columnType(type: string): string {
  return TYPE_MAP[type.toLowerCase()] ?? "text";
}

/** Converts the spec data models to safe table definitions. */
export function tablesFromSpec(spec: AppSpec): SqlTable[] {
  const seen = new Set<string>();
  const tables: SqlTable[] = [];
  for (const model of spec.dataModels ?? []) {
    if (!IDENTIFIER.test(model.name)) {
      throw new Error(`invalid table name: ${model.name}`);
    }
    if (model.name === "profiles" || seen.has(model.name)) continue;
    seen.add(model.name);
    const columns: Array<{ name: string; type: string; required: boolean }> = [];
    const used = new Set(["id", "user_id", "created_at", "updated_at"]);
    for (const field of model.fields ?? []) {
      if (!IDENTIFIER.test(field.name)) {
        throw new Error(`invalid column name: ${field.name}`);
      }
      if (used.has(field.name)) continue;
      used.add(field.name);
      columns.push({
        name: field.name,
        type: columnType(field.type),
        required: Boolean(field.required),
      });
    }
    tables.push({ name: model.name, columns });
  }
  return tables;
}

function profilesSql(): string {
  return `-- profiles for auth.users
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
`;
}

function tableSql(table: SqlTable): string {
  const name = quoteIdent(table.name);
  const columns = table.columns.map((column) =>
    `  ${quoteIdent(column.name)} ${column.type}` +
    (column.required ? " not null" : "")
  );
  const body = [
    "  id uuid primary key default gen_random_uuid()",
    "  user_id uuid not null references auth.users(id) on delete cascade",
    ...columns,
    "  created_at timestamptz not null default now()",
    "  updated_at timestamptz not null default now()",
  ].join(",\n");

  return `-- ${table.name}
create table if not exists public.${name} (
${body}
);

alter table public.${name} enable row level security;

drop policy if exists "${table.name}_select_own" on public.${name};
create policy "${table.name}_select_own" on public.${name}
  for select using (auth.uid() = user_id);

drop policy if exists "${table.name}_insert_own" on public.${name};
create policy "${table.name}_insert_own" on public.${name}
  for insert with check (auth.uid() = user_id);

drop policy if exists "${table.name}_update_own" on public.${name};
create policy "${table.name}_update_own" on public.${name}
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "${table.name}_delete_own" on public.${name};
create policy "${table.name}_delete_own" on public.${name}
  for delete using (auth.uid() = user_id);
`;
}

/**
 * Full migration for a new per-app project: profiles, one table per data
 * model, owner-based RLS on every table. Service-role keys are never included.
 */
export function buildSupabaseMigration(spec: AppSpec): string {
  const tables = tablesFromSpec(spec);
  return [
    "-- OneClick Studio per-app schema. Generated from AppSpec.",
    "create extension if not exists pgcrypto;",
    "",
    profilesSql(),
    ...tables.map(tableSql),
    "-- storage: avatars bucket, public read for images",
    "insert into storage.buckets (id, name, public)",
    "  values ('avatars', 'avatars', true)",
    "  on conflict (id) do nothing;",
    "",
  ].join("\n");
}
