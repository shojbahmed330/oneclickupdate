// Shared helpers for the native Flutter build pipeline. The secret falls back
// to the existing GITHUB_WEBHOOK_SECRET so no new secret is required for v1;
// set NATIVE_BUILD_SECRET to rotate onto a dedicated one.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

export const NATIVE_CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-build-secret",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...NATIVE_CORS, "Content-Type": "application/json" },
  });
}

function currentSecret(): string | null {
  return (
    Deno.env.get("NATIVE_BUILD_SECRET") ??
    Deno.env.get("GITHUB_WEBHOOK_SECRET") ??
    null
  );
}

/** Secret handed to the workflow as its webhook_secret input. */
export function getBuildSecret(): string | null {
  return currentSecret();
}

export function hasValidBuildSecret(req: Request): boolean {
  const secret = currentSecret();
  if (!secret) return false;

  const provided = req.headers.get("x-build-secret") ?? "";
  if (provided === secret) return true;

  // Rotation window: accept the previous value for in-flight builds.
  const previous = Deno.env.get("NATIVE_BUILD_SECRET_PREVIOUS") ??
    Deno.env.get("GITHUB_WEBHOOK_SECRET_PREVIOUS");
  return Boolean(previous) && provided === previous;
}

export function adminClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}

export const NATIVE_BUILD_STEPS: Array<{
  key: string;
  label: string;
  order: number;
}> = [
  { key: "queued", label: "Queued on GitHub Actions", order: 1 },
  { key: "checkout", label: "Preparing the Flutter base", order: 2 },
  { key: "files", label: "Applying generated files", order: 3 },
  { key: "identity", label: "Applying app name and package", order: 4 },
  { key: "pub_get", label: "Resolving Flutter dependencies", order: 5 },
  { key: "codegen", label: "Generating Drift database code", order: 6 },
  { key: "analyze", label: "Static analysis (flutter analyze)", order: 7 },
  { key: "test", label: "Widget tests (flutter test)", order: 8 },
  { key: "build", label: "Compiling the debug APK", order: 9 },
  { key: "upload", label: "Uploading the APK", order: 10 },
  { key: "ready", label: "APK ready to install", order: 11 },
];

const ALLOWED_PATHS = [
  /^lib\//,
  /^assets\//,
  /^test\//,
  /^pubspec\.yaml$/,
  /^analysis_options\.yaml$/,
];

/** Mirrors native/scripts/apply_files.mjs; android/ is owned by the base. */
export function isAllowedNativePath(path: string): boolean {
  if (!path || path.includes("\\") || path.startsWith("/")) return false;
  const normalized = path.replace(/\/+/g, "/");
  if (normalized.split("/").includes("..")) return false;
  return ALLOWED_PATHS.some((pattern) => pattern.test(normalized));
}

export function fallbackPackageId(projectId: string): string {
  const suffix = projectId.replace(/[^a-z0-9]/gi, "").slice(0, 10)
    .toLowerCase() || "app";
  return `com.oneclickstudio.app_${suffix}`;
}

export function normalizeBuildRepo(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim().replace(/\.git$/i, "");
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(trimmed)) return trimmed;

  try {
    const url = new URL(trimmed);
    if (!/(^|\.)github\.com$/i.test(url.hostname)) return null;
    const [owner, repo] = url.pathname.split("/").filter(Boolean);
    const name = repo?.replace(/\.git$/i, "");
    return owner && name ? `${owner}/${name}` : null;
  } catch {
    return null;
  }
}
