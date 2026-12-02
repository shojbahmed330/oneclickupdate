// Generation and repair prompts for the native Flutter agent. The base
// architecture is pinned; the model edits it instead of re-scaffolding.

import type { AppSpec } from "../../_shared/nativeTypes.ts";
import type { CloudPromptContext } from "../supabaseCloud.ts";

export type PromptInput = {
  mode: "generate" | "repair";
  spec: AppSpec;
  files: string[];
  shellFiles?: Record<string, string>;
  errors?: unknown;
  cloud?: CloudPromptContext;
};

const BASE_CONTRACT = `Pinned Flutter base (do not re-scaffold):
- lib/main.dart installs error handlers and runs OneClickApp.
- lib/app/app.dart owns MaterialApp.router, ProviderScope, theme and locales.
- lib/app/router.dart exports appRouterProvider; add one GoRoute per screen there.
- lib/app/theme.dart exports kSeedColor and buildLightTheme/buildDarkTheme.
- lib/core/i18n.dart: AppLocalizations.of(context).t('key'), with _en and _bn maps.
- lib/core/storage/local_db.dart: Drift LocalDb + AppSettings table. Add tables and list them in @DriftDatabase(tables: [...]).
- lib/design_system/design_system.dart: the one studio design system (tokens,
  AppScaffold, AppButton, AppTextField, AppCard, AppSectionHeader,
  AppEmptyState, AppErrorState, AppLoading, AppSkeleton, AppNavShell,
  AppNavBar, AppChip, AppAvatar, AppListTile, AppBadge, AppDialog,
  AppBottomSheet, AppSnackbar, AppDivider and the domain composites).
- lib/core/widgets/app_scaffold.dart: compatibility re-export of AppScaffold.
- lib/features/home/home_screen.dart: first screen.

Professional rules:
- Build exactly the screens in the spec, no more. A small utility app (for
  example a calculator) can have 3-5 screens; do not add onboarding, login,
  profile, settings or About unless the spec lists them. Every screen must
  earn its place; no filler screens.
- Import '../../design_system/design_system.dart' in every screen file. Use
  AppScaffold for the page shell, AppButton for buttons, AppTextField for
  inputs, AppCard for surfaces, AppSectionHeader for sections and
  AppEmptyState/AppErrorState/AppLoading for the non-content states.
- Use AppSpacing/AppRadius/AppSizes for spacing and sizes, and
  Theme.of(context).colorScheme / textTheme for colour and type.
- Root tab layouts use AppNavShell (bottom bar on phones, rail on tablets);
  products use ProductCard, categories use CategoryCard, cart lines use
  CartLineTile, courses use CourseCard, orders use OrderTile and quizzes use
  QuizCard.
- Never hardcode a colour (Colors.* or Color(0x...)), never write raw
  TextStyle(fontSize: ...) and never use magic EdgeInsets values.
- Every data screen has loading, empty, error and success states.
- Reuse private widgets inside the file; put genuinely shared widgets in
  lib/core/widgets/ only when a later screen can import them.
- Navigation: one GoRoute per screen; use context.go / context.push. If the app
  has 4+ primary sections, generate a NavigationBar shell.
- Keep build() free of business logic; put state in Riverpod providers.
- Riverpod 3: no StateProvider/StateNotifierProvider; use NotifierProvider or
  AsyncNotifierProvider. Read AsyncValue with .value, never valueOrNull.
- When a screen uses Drift helpers (innerJoin, sum, lower, counts), import
  package:drift/drift.dart in that file; imports are not transitive.
- Detail screens read their route parameter from GoRouterState; do not require
  constructor arguments that the router cannot pass.
- Detail links use path parameters ('/detail/:id'), never query strings such as
  '?id='.
- Accessibility: 48dp tap targets, Semantics on icon-only buttons, readable
  contrast, no overflow on small screens.
- Local-first user data in Drift. Never SharedPreferences for user data.
- Every visible string exists in both _en and _bn.
- Never write .g.dart files; CI runs build_runner.
- Never edit android/, pubspec.yaml, .github/ or generated files.
- No new dependencies. No analytics, ads or tracking.`;

const CLOUD_CONTRACT = `Cloud mode (the user linked this app's Supabase project):
- lib/core/cloud/cloud_config.dart: generated URL, public anon key and table map.
- lib/core/cloud/cloud_auth.dart: CloudAuth.signIn / signUp / signOut / user.
- lib/core/cloud/cloud_store.dart: CloudStore.list / where / insert / update /
  remove. It adds user_id automatically and RLS scopes every row to that user.
- lib/main.dart initializes Supabase from cloud_config.dart.
- Login and signup screens use CloudAuth, never a local password hash.
- A local user/account model with a password field is replaced by CloudAuth;
  never create or use a password table.
- Every data screen uses CloudStore with the exact tables listed below. Do not
  write SQL, do not create tables, and do not invent table names.
- Never pass id, user_id, created_at or updated_at to CloudStore.insert/update;
  the database and CloudStore fill them.
- Drift is only for local settings or offline drafts, never for the main data.
- If CloudAuth.signUp returns false, show an "email confirmation" message and
  link to login; do not claim the account is ready.`;

const LOCAL_CONTRACT = `Cloud/Supabase is not enabled for this project; keep user data in
Drift (lib/core/storage/local_db.dart) and never add a network database.`;

const GENERATION_RULES_LOCAL = `Build the app described by the spec. The shell files above are
current in the workspace: do NOT call read_file on router.dart, i18n.dart,
local_db.dart, home_screen.dart or app.dart. Read at most two other files.
1. Create one file per spec screen: the first screen in home_screen.dart,
   the rest under lib/features/<screen-key-with-underscores>/.
2. Implement each screen contract: its sections, data, states, actions and
   navigation. A contract action must navigate, save data or change state.
3. Add Drift tables for the spec data models (local storage).
4. Rewrite lib/app/router.dart with every route.
5. Rewrite lib/core/i18n.dart with every label (_en and _bn).
6. Wire real state with Riverpod; seed demo data only when it helps.
7. Call done_native with a one-line summary when the app is complete.
Your result must create or change at least one file under lib/features/;
returning the base shell unchanged is a failure.`;

const GENERATION_RULES_CLOUD = `Build the app described by the spec. The shell files above are
current in the workspace: do NOT call read_file on router.dart, i18n.dart,
local_db.dart, home_screen.dart, app.dart or the cloud files. Read at most two
other files.
1. Create one file per spec screen: the first screen in home_screen.dart,
   the rest under lib/features/<screen-key-with-underscores>/.
2. Implement each screen contract: its sections, data, states, actions and
   navigation. A contract action must navigate, save data or change state.
3. The Supabase tables and RLS already exist. Use CloudStore for every data
   screen. Do not add Drift tables for the app's main models.
4. Login and signup use CloudAuth and handle auth errors; profile uses the
   signed-in CloudAuth.user and cloudProfilesTable.
5. Rewrite lib/app/router.dart with every route.
6. Rewrite lib/core/i18n.dart with every label (_en and _bn).
7. Wire real state with Riverpod; use FutureBuilder/AsyncNotifier for cloud
   reads and show loading, empty, error and content states.
8. Call done_native with a one-line summary when the app is complete.
Your result must create or change at least one file under lib/features/;
returning the base shell unchanged is a failure.`;

const REPAIR_RULES = `Repair a failed cloud build with the smallest correct change.
1. Read the error stages and the files they mention.
2. read_file before editing; fix the root cause, not the symptom.
3. Do not rewrite unrelated screens.
4. Call done_native when every error is addressed.`;

export function buildFlutterSystemPrompt(input: PromptInput): string {
  const files = input.files.slice(0, 200).join("\n");
  const shell = input.shellFiles
    ? Object.entries(input.shellFiles)
      .filter(([, content]) => content)
      .map(([path, content]) => `--- ${path} ---\n${content}`)
      .join("\n\n")
    : "";
  const cloud = input.cloud;
  const cloudTables = cloud
    ? cloud.tables.map((table) =>
      `- ${table.model} -> ${table.table} ` +
      `(${table.columns.map((column) => `${column.name}:${column.type}`).join(", ") || "id, user_id"})`
    ).join("\n")
    : "";
  const cloudSection = cloud
    ? `\n${CLOUD_CONTRACT}\nProfiles table: ${cloud.profilesTable}\nCloud tables:\n${cloudTables}\n`
    : `\n${LOCAL_CONTRACT}\n`;

  return `You are OneClick Studio's native Flutter engineer.

${BASE_CONTRACT}${cloudSection}

Current workspace files:
${files}

${shell ? `Current shell file contents (already in the workspace; do not read these):\n${shell}\n` : ""}
Spec:
${JSON.stringify(input.spec, null, 2)}

Mode: ${input.mode}

${input.mode === "generate"
    ? (cloud ? GENERATION_RULES_CLOUD : GENERATION_RULES_LOCAL)
    : REPAIR_RULES}`;
}

export function buildGenerationUserPrompt(prompt: string): string {
  return `User request:
"""
${prompt.slice(0, 4000)}
"""

Implement it now in the pinned base.`;
}

export function buildRepairUserPrompt(errors: unknown): string {
  return `The cloud build failed. Errors:
"""
${JSON.stringify(errors ?? [], null, 2).slice(0, 8000)}
"""

Fix the project, then call done_native.`;
}
