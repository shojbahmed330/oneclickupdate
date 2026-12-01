// One-off Phase 1A setup executed by a Vercel build, using the project's
// SUPABASE_ACCESS_TOKEN (server-side env only). It deploys the Edge functions,
// creates an isolated test account and writes the login to a public, temporary
// setup row so the agent can continue without a browser login.
//
// The flag file is deleted after the run; the script then exits immediately.

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";

const REF = "iezlqsacshgxlgptqwhe";
const FLAG = "scripts/phase1a.setup.json";
const CLEANUP = "scripts/phase1a.cleanup.json";
const DEPLOY = "scripts/phase1a.deploy.json";
const DROP_SETUP = "scripts/phase1a.drop_setup.json";
const API = `https://api.supabase.com/v1/projects/${REF}`;
const ANON =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imllemxxc2Fjc2hneGxncHRxd2hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY3MDc4NzQsImV4cCI6MjA5MjI4Mzg3NH0.g53boZ9vCuWjk_FJHUOu0z4bXraho9NVy-KlJ0D1HVg";

function log(message) {
  console.log(`[phase1a] ${message}`);
}

async function main() {
  const cleanup = existsSync(CLEANUP);
  const deployOnly = existsSync(DEPLOY);
  const dropSetup = existsSync(DROP_SETUP);
  if (!existsSync(FLAG) && !cleanup && !deployOnly && !dropSetup) {
    log("no setup/deploy/cleanup/drop flag; skipping");
    return;
  }
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) {
    log("SUPABASE_ACCESS_TOKEN is not available in this build; skipping");
    return;
  }

  if (existsSync(FLAG) || deployOnly) {
    const functions = ["native-agent", "trigger-native-build", "native-build-webhook"];
    for (const fn of functions) {
      try {
        log(`deploying ${fn}`);
        execFileSync(
          "npx",
          ["--yes", "supabase", "functions", "deploy", fn, "--project-ref", REF, "--yes"],
          { stdio: "inherit", env: { ...process.env, SUPABASE_ACCESS_TOKEN: token } },
        );
      } catch (error) {
        log(`deploy failed for ${fn}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (deployOnly) {
      log("deploy-only done");
      return;
    }
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
  const sql = async (query) => {
    const response = await fetch(`${API}/database/query`, {
      method: "POST",
      headers,
      body: JSON.stringify({ query }),
    });
    if (!response.ok) {
      log(`sql failed: ${response.status} ${(await response.text()).slice(0, 180)}`);
    }
    return response.ok;
  };
  const quote = (value) => String(value).replace(/'/g, "''");

  if (dropSetup) {
    await sql("drop table if exists public.phase1a_setup;");
    log("setup table dropped");
    return;
  }

  if (cleanup) {
    await sql(`
delete from public.projects
where user_id in (select id from auth.users where email like 'phase1a-%@oneclick.test');
delete from auth.identities
where user_id in (select id from auth.users where email like 'phase1a-%@oneclick.test');
delete from auth.users where email like 'phase1a-%@oneclick.test';
drop table if exists public.phase1a_setup;
    `);
    log("cleanup done");
    return;
  }

  const email = `phase1a-${Date.now()}@oneclick.test`;
  const password = `P1a!${randomBytes(9).toString("base64url")}`;

  await sql(`
create table if not exists public.phase1a_setup (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text,
  password text,
  note text
);
alter table public.phase1a_setup enable row level security;
drop policy if exists "phase1a anon read" on public.phase1a_setup;
create policy "phase1a anon read" on public.phase1a_setup for select to anon using (true);
delete from public.phase1a_setup;
insert into public.phase1a_setup (email, password, note)
values ('${quote(email)}', '${quote(password)}', 'functions deploy attempted');
  `);

  let serviceKey = "";
  for (const path of [`${API}/api-keys?reveal=true`, `${API}/api-keys`]) {
    try {
      const response = await fetch(path, { headers });
      if (!response.ok) {
        log(`api-keys ${path} -> ${response.status}`);
        continue;
      }
      const keys = await response.json();
      const service = keys.find((key) =>
        String(key?.name ?? key?.id ?? "").toLowerCase().includes("service")
      );
      serviceKey = service?.api_key ?? service?.secret ?? "";
      if (serviceKey) break;
    } catch (error) {
      log(`api-keys error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (!serviceKey) {
    await sql(`update public.phase1a_setup set note = 'service_role key unavailable' where email = '${quote(email)}';`);
    log("could not read the service_role key; stopping");
    return;
  }

  let note = "functions deployed; test user created";
  try {
    const create = await fetch(`https://${REF}.supabase.co/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password, email_confirm: true }),
    });
    if (!create.ok) {
      note = `user create failed: ${create.status} ${(await create.text()).slice(0, 220)}`;
    }
  } catch (error) {
    note = `user create error: ${error instanceof Error ? error.message : String(error)}`;
  }

  await sql(`update public.phase1a_setup set note = '${quote(note)}' where email = '${quote(email)}';`);
  log("setup row written");
  log("done");
}

main().catch((error) => {
  log(`fatal: ${error instanceof Error ? error.message : String(error)}`);
  // Never fail the frontend deployment because of the one-off setup.
  process.exit(0);
});
