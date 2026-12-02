// Cloud mode for the native generator.
//
// A generated app can use the Supabase project the user linked to its OneClick
// project. The schema is applied with the user's OAuth token, every table gets
// an app prefix, and the generated Flutter app gets a small auth + CRUD layer.
// The PAT / service-role key is never written into the generated app.

import type { AppSpec } from "../_shared/nativeTypes.ts";
import {
  decrypt,
  encrypt,
  getValidAccessToken,
  SBOAUTH_API_BASE,
} from "../_shared/sboauth.ts";
import {
  buildCloudSchemaSql,
  cloudProfilesTable,
  cloudTablePrefix,
  cloudTablesFromSpec,
  type CloudTable,
} from "./supabaseSchema.ts";
import type { Workspace } from "./tools/fs.ts";

export const CLOUD_CONFIG_PATH = "lib/core/cloud/cloud_config.dart";
export const CLOUD_AUTH_PATH = "lib/core/cloud/cloud_auth.dart";
export const CLOUD_STORE_PATH = "lib/core/cloud/cloud_store.dart";
export const CLOUD_PATHS = [CLOUD_CONFIG_PATH, CLOUD_AUTH_PATH, CLOUD_STORE_PATH];

export type CloudLink = {
  projectId: string;
  userId: string;
  projectRef: string;
  apiUrl: string;
  anonKey: string;
};

export type CloudRuntime = CloudLink & {
  prefix: string;
  profilesTable: string;
  tables: CloudTable[];
};

export type CloudPromptContext = {
  projectRef: string;
  prefix: string;
  profilesTable: string;
  tables: Array<{
    model: string;
    table: string;
    columns: Array<{ name: string; type: string; required: boolean }>;
  }>;
};

const AUTH_SCREEN = /log ?in|sign ?in|sign ?up|register|account|auth/i;

export function hasAuthScreens(spec: AppSpec): boolean {
  return (spec.screens ?? []).some((screen) =>
    AUTH_SCREEN.test(
      `${screen.key} ${screen.label} ${screen.route} ${screen.purpose}`,
    )
  );
}

/** Supabase auth is used for account apps; data models follow that choice. */
export function normalizeCloudSpec(spec: AppSpec): AppSpec {
  const wantsAuth = spec.auth !== "none" || hasAuthScreens(spec);
  if (!wantsAuth) return spec;
  return {
    ...spec,
    auth: "supabase",
    dataModels: (spec.dataModels ?? []).map((model) => ({
      ...model,
      storage: "supabase" as const,
    })),
  };
}

export function isCloudSpec(spec: AppSpec): boolean {
  return spec.auth === "supabase" ||
    (spec.dataModels ?? []).some((model) => model.storage === "supabase");
}

/** A chat command that asks the platform to move the app onto its backend. */
export function isCloudMigrationPrompt(prompt: string): boolean {
  return /(?:supabase|row[- ]level security|\brls\b|migrat(?:e|ion)|cloud backend|backend tables?|\bbackend\b)/i
    .test(prompt) ||
    /(?:create|make|set ?up|apply).{0,40}(?:tables?|schema|database)/i.test(prompt) ||
    /(?:সুপাবেস|মাইগ্রেশন|টেবিল|ডাটাবেস|আরএলএস)/i.test(prompt);
}

export async function loadCloudLink(
  admin: any,
  projectId: string,
  userId: string,
): Promise<CloudLink | null> {
  const { data, error } = await admin
    .from("project_supabase_links")
    .select("user_id, supabase_project_ref, api_url, anon_key_encrypted")
    .eq("project_id", projectId)
    .maybeSingle();
  if (error || !data) return null;
  if (String(data.user_id) !== userId) return null;

  const projectRef = String(data.supabase_project_ref ?? "");
  if (!projectRef) return null;

  let anonKey = "";
  if (data.anon_key_encrypted) {
    try {
      anonKey = await decrypt(String(data.anon_key_encrypted));
    } catch {
      // A key from an older encryption key is treated as missing; provisioning
      // fetches a fresh public anon key with the OAuth token.
      anonKey = "";
    }
  }

  return {
    projectId,
    userId,
    projectRef,
    apiUrl: String(data.api_url ?? `https://${projectRef}.supabase.co`),
    anonKey,
  };
}

export function buildCloudRuntime(
  link: CloudLink,
  spec: AppSpec,
): CloudRuntime {
  return {
    ...link,
    prefix: cloudTablePrefix(link.projectId),
    profilesTable: cloudProfilesTable(link.projectId),
    tables: cloudTablesFromSpec(spec, link.projectId),
  };
}

export function cloudPromptContext(cloud: CloudRuntime): CloudPromptContext {
  return {
    projectRef: cloud.projectRef,
    prefix: cloud.prefix,
    profilesTable: cloud.profilesTable,
    tables: cloud.tables.map((table) => ({
      model: table.model,
      table: table.table,
      columns: table.columns,
    })),
  };
}

function cloudError(status: number, text: string): string {
  let detail = text.slice(0, 500);
  try {
    const parsed = JSON.parse(text);
    detail = String(parsed?.message ?? parsed?.error ?? detail);
  } catch {
    // keep the raw text
  }
  if (/not accessible|inactive|paused/i.test(detail)) {
    return "The connected Supabase project is paused. Restore it in the Supabase dashboard, then retry.";
  }
  if (status === 401 || status === 403) {
    return "The Supabase connection expired or was revoked. Reconnect it from the app.";
  }
  return detail || `Supabase schema request failed (${status}).`;
}

async function fetchAnonKey(accessToken: string, projectRef: string): Promise<string> {
  const response = await fetch(
    `${SBOAUTH_API_BASE}/projects/${projectRef}/api-keys?reveal=true`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!response.ok) return "";
  const keys = await response.json().catch(() => []);
  if (!Array.isArray(keys)) return "";
  const anon = keys.find((key: any) =>
    key?.name === "anon" || key?.name === "anon_key"
  );
  return String(anon?.api_key ?? anon?.value ?? "");
}

/**
 * Applies the prefixed schema + RLS to the user's linked project and returns
 * the runtime the generated app needs. Safe to call more than once.
 */
export async function provisionCloudRuntime(
  admin: any,
  link: CloudLink,
  spec: AppSpec,
): Promise<CloudRuntime> {
  let accessToken: string;
  try {
    accessToken = await getValidAccessToken(admin, link.userId);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      /No Supabase connection|revoked/i.test(message)
        ? "No active Supabase connection. Connect the backend from the app, then retry."
        : `Could not refresh the Supabase connection: ${message}`,
    );
  }

  // A paused free project cannot run SQL or return its API keys. Report that
  // directly instead of a confusing "anon key missing" error.
  const statusResponse = await fetch(
    `${SBOAUTH_API_BASE}/projects/${link.projectRef}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (statusResponse.ok) {
    const project = await statusResponse.json().catch(() => ({}));
    if (project?.status && project.status !== "ACTIVE_HEALTHY") {
      throw new Error(
        "The connected Supabase project is paused. Restore it in the Supabase " +
        "dashboard, then retry.",
      );
    }
  }

  let anonKey = link.anonKey;
  if (!anonKey) {
    anonKey = await fetchAnonKey(accessToken, link.projectRef);
    if (anonKey) {
      await admin
        .from("project_supabase_links")
        .update({ anon_key_encrypted: await encrypt(anonKey) })
        .eq("project_id", link.projectId);
    }
  }
  if (!anonKey) {
    throw new Error(
      "The connected Supabase project did not return an anon key. Reconnect the backend and retry.",
    );
  }

  const sql = buildCloudSchemaSql(spec, link.projectId);
  const response = await fetch(
    `${SBOAUTH_API_BASE}/projects/${link.projectRef}/database/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query: sql }),
    },
  );
  if (!response.ok) {
    throw new Error(cloudError(response.status, await response.text()));
  }

  return buildCloudRuntime({ ...link, anonKey }, spec);
}

function dartString(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/\$/g, "\\$")
    .replace(/\r?\n/g, "\\n");
}

function configDart(cloud: CloudRuntime, spec: AppSpec): string {
  const tables = cloud.tables
    .map((table) => `  '${dartString(table.model)}': '${dartString(table.table)}',`)
    .join("\n");
  return `/// Generated by OneClick Studio for this app only.
///
/// The anon key is the public Supabase client key. It is safe to ship in the
/// app because RLS protects the data. Never put a service-role key or a PAT
/// here; the generator only writes public client configuration.
const bool cloudEnabled = true;
const bool cloudAuthEnabled = ${spec.auth === "supabase" ? "true" : "false"};
const String cloudProjectRef = '${dartString(cloud.projectRef)}';
const String cloudUrl = '${dartString(cloud.apiUrl)}';
const String cloudAnonKey = '${dartString(cloud.anonKey)}';
const String cloudTablePrefix = '${dartString(cloud.prefix)}';
const String cloudProfilesTable = '${dartString(cloud.profilesTable)}';

/// AppSpec model name -> physical table in the connected Supabase project.
const Map<String, String> cloudTables = <String, String>{
${tables}
};

bool get isCloudConfigured =>
    cloudEnabled && cloudUrl.isNotEmpty && cloudAnonKey.isNotEmpty;
`;
}

const CLOUD_AUTH_DART = `import 'package:supabase_flutter/supabase_flutter.dart';

import 'cloud_config.dart';

/// Supabase email/password auth for generated login and signup screens.
class CloudAuth {
  const CloudAuth._();

  static bool get enabled => isCloudConfigured && cloudAuthEnabled;
  static SupabaseClient get _client => Supabase.instance.client;
  static User? get user => enabled ? _client.auth.currentUser : null;
  static String? get userId => user?.id;
  static bool get isSignedIn => user != null;
  static Stream<AuthState> get changes => _client.auth.onAuthStateChange;

  static Future<void> signIn({
    required String email,
    required String password,
  }) async {
    if (!enabled) throw StateError('Cloud auth is not configured');
    await _client.auth.signInWithPassword(
      email: email.trim(),
      password: password,
    );
    await ensureProfile();
  }

  /// Returns true when a session was created. False means the project requires
  /// email confirmation before the first sign-in.
  static Future<bool> signUp({
    required String email,
    required String password,
    String? fullName,
  }) async {
    if (!enabled) throw StateError('Cloud auth is not configured');
    final response = await _client.auth.signUp(
      email: email.trim(),
      password: password,
      data: <String, dynamic>{'full_name': fullName ?? ''},
    );
    if (response.session == null) return false;
    await ensureProfile(fullName: fullName);
    return true;
  }

  static Future<void> signOut() async {
    if (!enabled) return;
    await _client.auth.signOut();
  }

  /// Keeps exactly one profile row for the signed-in auth user.
  static Future<void> ensureProfile({String? fullName}) async {
    final current = user;
    if (current == null) return;
    final name = (fullName ?? current.userMetadata?['full_name'] ?? '').toString();
    await _client.from(cloudProfilesTable).upsert(<String, dynamic>{
      'id': current.id,
      'email': current.email,
      'full_name': name,
      'updated_at': DateTime.now().toUtc().toIso8601String(),
    });
  }
}
`;

const CLOUD_STORE_DART = `import 'package:supabase_flutter/supabase_flutter.dart';

import 'cloud_config.dart';

/// CRUD facade for generated screens. RLS scopes every row to the signed-in
/// user, and insert() adds user_id automatically.
class CloudStore {
  const CloudStore._();

  static bool get enabled => isCloudConfigured;
  static String? get userId =>
      enabled ? Supabase.instance.client.auth.currentUser?.id : null;
  static SupabaseClient get _client => Supabase.instance.client;

  static String tableFor(String model) =>
      cloudTables[model] ?? '\$cloudTablePrefix\$model';

  static Future<List<Map<String, dynamic>>> list(
    String model, {
    String orderBy = 'created_at',
    bool ascending = false,
    int limit = 100,
  }) async {
    final id = userId;
    if (id == null) return const <Map<String, dynamic>>[];
    final rows = await _client
        .from(tableFor(model))
        .select()
        .eq('user_id', id)
        .order(orderBy, ascending: ascending)
        .limit(limit);
    return _rows(rows);
  }

  static Future<List<Map<String, dynamic>>> where({
    required String model,
    required String column,
    required Object value,
    String orderBy = 'created_at',
    bool ascending = false,
    int limit = 100,
  }) async {
    final id = userId;
    if (id == null) return const <Map<String, dynamic>>[];
    final rows = await _client
        .from(tableFor(model))
        .select()
        .eq('user_id', id)
        .eq(column, value)
        .order(orderBy, ascending: ascending)
        .limit(limit);
    return _rows(rows);
  }

  static Future<Map<String, dynamic>> insert(
    String model,
    Map<String, dynamic> values,
  ) async {
    final id = userId;
    if (id == null) throw StateError('Sign in to save data');
    final row = await _client.from(tableFor(model)).insert(<String, dynamic>{
      ...values,
      'user_id': id,
    }).select().single();
    return Map<String, dynamic>.from(row as Map);
  }

  static Future<Map<String, dynamic>> update(
    String model,
    String id,
    Map<String, dynamic> values,
  ) async {
    final row = await _client.from(tableFor(model)).update(<String, dynamic>{
      ...values,
      'updated_at': DateTime.now().toUtc().toIso8601String(),
    }).eq('id', id).select().single();
    return Map<String, dynamic>.from(row as Map);
  }

  static Future<void> remove(String model, String id) async {
    await _client.from(tableFor(model)).delete().eq('id', id);
  }

  static List<Map<String, dynamic>> _rows(dynamic rows) {
    if (rows is! List) return const <Map<String, dynamic>>[];
    return rows
        .whereType<Map>()
        .map((row) => Map<String, dynamic>.from(row))
        .toList(growable: false);
  }
}
`;

const CLOUD_MAIN_DART = `import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'app/app.dart';
import 'core/cloud/cloud_config.dart';
import 'core/errors.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  installErrorHandlers();
  if (isCloudConfigured) {
    await Supabase.initialize(url: cloudUrl, publishableKey: cloudAnonKey);
  }
  runApp(const OneClickApp());
}
`;

function withSupabaseDependency(pubspec: string): string {
  if (/^\s*supabase_flutter\s*:/m.test(pubspec)) return pubspec;
  const eol = pubspec.includes("\r\n") ? "\r\n" : "\n";
  const dependency = `  supabase_flutter: ^2.18.0`;
  if (/^\s*drift_flutter\s*:/m.test(pubspec)) {
    return pubspec.replace(
      /^(\s*drift_flutter\s*:[^\r\n]*)(\r?\n)/m,
      `$1$2${dependency}$2`,
    );
  }
  return pubspec.replace(
    /^(\s*flutter_localizations\s*:\s*\r?\n\s*sdk:\s*flutter\s*\r?\n)/m,
    `$1${dependency}${eol}`,
  );
}

/** Writes the cloud files and patches the pinned base for a cloud app. */
export function applyCloudBase(
  workspace: Workspace,
  cloud: CloudRuntime,
  spec: AppSpec,
): string[] {
  const changed: string[] = [];
  const files: Array<[string, string]> = [
    [CLOUD_CONFIG_PATH, configDart(cloud, spec)],
    [CLOUD_AUTH_PATH, CLOUD_AUTH_DART],
    [CLOUD_STORE_PATH, CLOUD_STORE_DART],
    ["lib/main.dart", CLOUD_MAIN_DART],
  ];
  for (const [path, content] of files) {
    if (workspace.get(path) !== content) {
      workspace.set(path, content);
      changed.push(path);
    }
  }

  const pubspec = workspace.get("pubspec.yaml");
  if (pubspec) {
    const next = withSupabaseDependency(pubspec);
    if (next !== pubspec) {
      workspace.set("pubspec.yaml", next);
      changed.push("pubspec.yaml");
    }
  }
  return changed;
}
