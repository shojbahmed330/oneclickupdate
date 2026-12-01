// Phase 1A end-to-end test: read the setup account, create a non-shop app,
// generate it, seed it, build the APK and download it. Runs locally; no
// browser login is needed because the test account is created by the Vercel
// setup build.

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const REF = "iezlqsacshgxlgptqwhe";
const ANON =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imllemxxc2Fjc2hneGxncHRxd2hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY3MDc4NzQsImV4cCI6MjA5MjI4Mzg3NH0.g53boZ9vCuWjk_FJHUOu0z4bXraho9NVy-KlJ0D1HVg";
const PROMPT =
  "Build a professional learning app called StudyHub with 15 screens: onboarding, login, signup, dashboard, courses, course detail, lessons, lesson detail, quizzes, quiz detail, progress, assignments, notifications, profile, settings. Students can browse courses, enroll, read lessons, take quizzes and track progress. Use local data with English and Bangla labels.";
const HEADERS = { apikey: ANON, Authorization: `Bearer ${ANON}` };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function rest(path, token = ANON, options = {}) {
  const headers = {
    apikey: ANON,
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    ...(options.headers ?? {}),
  };
  const response = await fetch(`https://${REF}.supabase.co${path}`, {
    ...options,
    headers,
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${path} -> ${response.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

async function signIn(email, password) {
  const response = await fetch(
    `https://${REF}.supabase.co/auth/v1/token?grant_type=password`,
    {
      method: "POST",
      headers: { apikey: ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    },
  );
  const data = await response.json();
  if (!response.ok) throw new Error(`sign in failed: ${response.status} ${JSON.stringify(data).slice(0, 300)}`);
  return data;
}

async function waitForRun(runId, token, timeoutMs = 45 * 60 * 1000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const rows = await rest(
      `/rest/v1/native_runs?select=id,status,stage,generation_step,error&id=eq.${runId}`,
      token,
    );
    const run = rows?.[0];
    if (run) {
      console.log(`[phase1a] run ${run.status} ${run.stage} step=${run.generation_step ?? ""}`);
      if (run.status === "code_ready") return run;
      if (run.status === "failed") throw new Error(`generation failed: ${JSON.stringify(run.error ?? []).slice(0, 400)}`);
    }
    await sleep(12000);
  }
  throw new Error("generation timed out");
}

async function waitForBuild(buildId, token, timeoutMs = 20 * 60 * 1000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const rows = await rest(
      `/rest/v1/native_builds?select=id,status,apk_url,error&id=eq.${buildId}`,
      token,
    );
    const build = rows?.[0];
    if (build) {
      console.log(`[phase1a] build ${build.status}`);
      if (build.status === "ready") return build;
      if (build.status === "failed") return build;
    }
    await sleep(10000);
  }
  throw new Error("build timed out");
}

async function main() {
  const setupRows = await rest("/rest/v1/phase1a_setup?select=email,password,note&limit=1");
  const setup = setupRows?.[0];
  if (!setup?.email || !setup?.password) {
    console.log(`[phase1a] no setup account yet: ${JSON.stringify(setup ?? null)}`);
    return;
  }
  console.log(`[phase1a] setup note: ${setup.note}`);

  let session = await signIn(setup.email, setup.password);
  let token = session.access_token;
  const userId = session.user.id;
  console.log(`[phase1a] signed in as ${userId}`);

  const existing = await rest(
    `/rest/v1/projects?select=id,name&user_id=eq.${userId}&name=eq.${encodeURIComponent("StudyHub LMS test")}`,
    token,
  );
  let projectId = existing?.[0]?.id;
  if (!projectId) {
    const projects = await rest(
      "/rest/v1/projects",
      token,
      {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          name: "StudyHub LMS test",
          description: "Phase 1A non-e-commerce domain test",
          user_id: userId,
        }),
      },
    );
    projectId = projects?.[0]?.id;
  }
  if (!projectId) throw new Error("could not create the test project");
  console.log(`[phase1a] project ${projectId}`);

  const generated = await rest(
    "/functions/v1/native-agent",
    token,
    {
      method: "POST",
      body: JSON.stringify({ projectId, prompt: PROMPT }),
    },
  );
  const runId = generated?.runId;
  if (!runId) throw new Error(`generate did not return a run id: ${JSON.stringify(generated).slice(0, 300)}`);
  console.log(`[phase1a] run ${runId}, spec ${generated?.spec?.appName ?? ""} screens=${generated?.spec?.screens?.length ?? "?"}`);
  await waitForRun(runId, token);

  const seeded = await rest(
    "/functions/v1/native-agent",
    token,
    {
      method: "POST",
      body: JSON.stringify({ mode: "seed", projectId }),
    },
  );
  console.log(`[phase1a] seed ${JSON.stringify(seeded).slice(0, 300)}`);
  const seedRunId = seeded?.runId ?? runId;

  let attempt = 1;
  let build = null;
  for (; attempt <= 3; attempt++) {
    const started = await rest(
      "/functions/v1/trigger-native-build",
      token,
      {
        method: "POST",
        body: JSON.stringify({ projectId, runId: seedRunId, attempt }),
      },
    );
    build = await waitForBuild(started.buildId, token);
    if (build.status === "ready") break;
    console.log(`[phase1a] build failed; waiting for the repair worker`);
    await waitForRun(seedRunId, token).catch(() => {});
    await sleep(15000);
  }
  if (!build || build.status !== "ready" || !build.apk_url) {
    throw new Error(`build did not become ready: ${JSON.stringify(build?.error ?? null).slice(0, 500)}`);
  }

  const response = await fetch(build.apk_url);
  if (!response.ok) throw new Error(`APK download failed: ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  const target = join(homedir(), "Downloads", "StudyHub-Phase1A.apk");
  mkdirSync(join(homedir(), "Downloads"), { recursive: true });
  writeFileSync(target, buffer);
  const hash = createHash("sha256").update(buffer).digest("hex").toUpperCase();
  const result = {
    projectId,
    runId,
    seedRunId,
    buildId: build.id,
    apk: target,
    bytes: buffer.length,
    sha256: hash,
    screens: generated?.spec?.screens?.length ?? 0,
  };
  writeFileSync("phase1a-result.json", JSON.stringify(result, null, 2));
  console.log(`[phase1a] DONE ${JSON.stringify(result)}`);
}

main().catch((error) => {
  console.error(`[phase1a] failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
