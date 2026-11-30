// Emits a SQL seed that loads the verified habit fixture into a project.
// Usage: node native/scripts/seed_fixture_sql.mjs <projectId> <userId> <outFile>

import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const [, , projectId, userId, outFile] = process.argv;
if (!projectId || !userId || !outFile) {
  console.error("usage: node seed_fixture_sql.mjs <projectId> <userId> <outFile>");
  process.exit(2);
}

const root = process.cwd();
const baseRoot = path.join(root, "native/flutter_base");
const fixtureRoot = path.join(root, "scripts/native/fixtures/habit/files");

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(full));
    else files.push(full);
  }
  return files;
}

const files = new Map();

for (const full of await walk(path.join(baseRoot, "lib"))) {
  const rel = path.relative(baseRoot, full).split(path.sep).join("/");
  if (rel.endsWith(".g.dart")) continue;
  if (!rel.endsWith(".dart")) continue;
  files.set(rel, await readFile(full, "utf8"));
}
for (const name of ["pubspec.yaml", "analysis_options.yaml"]) {
  files.set(name, await readFile(path.join(baseRoot, name), "utf8"));
}
for (const full of await walk(fixtureRoot)) {
  const rel = path.relative(fixtureRoot, full).split(path.sep).join("/");
  files.set(rel, await readFile(full, "utf8"));
}

const spec = {
  version: 1,
  appName: "Habit Tracker",
  packageId: "com.oneclickstudio.habit_tracker",
  language: "en",
  category: "productivity",
  description: "A simple habit tracker with today, detail and new habit screens.",
  theme: { seedColor: "#6750A4", darkMode: false },
  screens: [
    {
      key: "home",
      label: "Today",
      purpose: "See today's habits and open one.",
      route: "/",
      components: ["list"],
      data: ["habits"],
    },
    {
      key: "habit-detail",
      label: "Habit",
      purpose: "Review recent history for a habit.",
      route: "/habit/:id",
      components: ["detail"],
      data: ["habits"],
    },
    {
      key: "new-habit",
      label: "New Habit",
      purpose: "Create a new habit.",
      route: "/habit/new",
      components: ["form"],
      data: ["habits"],
    },
  ],
  dataModels: [],
  auth: "none",
  nativeFeatures: [],
  integrations: [],
  build: { targetSdk: 35, minSdk: 23, versionName: "1.0.0", versionCode: 1 },
};

const q = (value) => `'${String(value).replaceAll("'", "''")}'`;
const rows = [...files.entries()].map(([file, content]) =>
  `(${q(projectId)}, ${q(userId)}, ${q(file)}, ${q(content)})`
);

const sql = `begin;

delete from public.project_files where project_id = ${q(projectId)};

insert into public.project_files (project_id, user_id, path, content) values
${rows.join(",\n")};

insert into public.app_specs (project_id, user_id, spec, language, status)
values (
  ${q(projectId)},
  ${q(userId)},
  ${q(JSON.stringify(spec))}::jsonb,
  'en',
  'ready'
)
on conflict (project_id) do update
set spec = excluded.spec,
    language = excluded.language,
    status = excluded.status,
    updated_at = now();

update public.native_runs
set status = 'generating',
    stage = 'generated',
    error = null,
    finished_at = null
where project_id = ${q(projectId)};

commit;
`;

await writeFile(path.resolve(outFile), sql, "utf8");
console.log(`wrote ${rows.length} files to ${outFile} (${sql.length} chars)`);
