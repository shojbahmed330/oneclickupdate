// Finish the existing StudyHub project: clean the stray drift import, rebuild,
// repair if needed, then download the APK.

import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const REF = "iezlqsacshgxlgptqwhe";
const ANON =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imllemxxc2Fjc2hneGxncHRxd2hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY3MDc4NzQsImV4cCI6MjA5MjI4Mzg3NH0.g53boZ9vCuWjk_FJHUOu0z4bXraho9NVy-KlJ0D1HVg";
const PROJECT = "8a99562e-f6d8-4afd-bf3a-d4c6b965755c";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function rest(path, token = ANON, options = {}) {
  const response = await fetch(`https://${REF}.supabase.co${path}`, {
    ...options,
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${path} -> ${response.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

async function signIn(email, password) {
  const response = await fetch(`https://${REF}.supabase.co/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: ANON, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`sign in failed: ${JSON.stringify(data).slice(0, 300)}`);
  return data.access_token;
}

async function waitForRun(runId, token, timeoutMs = 30 * 60 * 1000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const run = (await rest(`/rest/v1/native_runs?select=status,stage,error&id=eq.${runId}`, token))?.[0];
    if (run) {
      console.log(`[finish] run ${run.status} ${run.stage}`);
      if (run.status === "code_ready") return run;
      if (run.status === "failed") throw new Error(`run failed: ${JSON.stringify(run.error ?? []).slice(0, 400)}`);
    }
    await sleep(10000);
  }
  throw new Error("run wait timed out");
}

async function waitForBuild(buildId, token, timeoutMs = 20 * 60 * 1000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const build = (await rest(`/rest/v1/native_builds?select=id,status,apk_url,error&id=eq.${buildId}`, token))?.[0];
    if (build) {
      console.log(`[finish] build ${build.status}`);
      if (build.status === "ready" || build.status === "failed") return build;
    }
    await sleep(10000);
  }
  throw new Error("build wait timed out");
}

async function main() {
  const setup = (await rest("/rest/v1/phase1a_setup?select=email,password&limit=1"))?.[0];
  if (!setup) throw new Error("no setup account");
  const token = await signIn(setup.email, setup.password);

  const cleanup = await rest("/functions/v1/native-agent", token, {
    method: "POST",
    body: JSON.stringify({ mode: "cleanup", projectId: PROJECT }),
  });
  console.log(`[finish] cleanup ${JSON.stringify(cleanup).slice(0, 250)}`);
  let runId = cleanup?.runId;
  if (!runId) {
    const runs = await rest(
      `/rest/v1/native_runs?select=id&project_id=eq.${PROJECT}&status=eq.code_ready&order=created_at.desc&limit=1`,
      token,
    );
    runId = runs?.[0]?.id;
  }
  if (!runId) throw new Error("no code_ready run to build");

  let build = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const started = await rest("/functions/v1/trigger-native-build", token, {
      method: "POST",
      body: JSON.stringify({ projectId: PROJECT, runId, attempt }),
    });
    build = await waitForBuild(started.buildId, token);
    if (build.status === "ready") break;
    console.log("[finish] build failed; waiting for repair");
    try {
      await waitForRun(runId, token);
    } catch (error) {
      console.log(`[finish] ${error instanceof Error ? error.message : String(error)}`);
    }
    await sleep(15000);
  }
  if (!build || build.status !== "ready" || !build.apk_url) {
    throw new Error(`build not ready: ${JSON.stringify(build?.error ?? null).slice(0, 800)}`);
  }

  const response = await fetch(build.apk_url);
  if (!response.ok) throw new Error(`download failed: ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  const target = join(homedir(), "Downloads", "StudyHub-Phase1A.apk");
  writeFileSync(target, buffer);
  const hash = createHash("sha256").update(buffer).digest("hex").toUpperCase();
  const result = {
    projectId: PROJECT,
    runId,
    buildId: build.id,
    apk: target,
    bytes: buffer.length,
    sha256: hash,
  };
  writeFileSync("phase1a-result.json", JSON.stringify(result, null, 2));
  console.log(`[finish] DONE ${JSON.stringify(result)}`);
}

main().catch((error) => {
  console.error(`[finish] failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
