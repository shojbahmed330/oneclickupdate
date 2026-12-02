// Validation for a user-provided Supabase connection. This module never stores
// or logs the keys; the Edge function persists the secret encrypted separately.

export type SupabaseConnectionInput = {
  projectUrl: string;
  anonKey: string;
};

const PROJECT_REF = /^[a-z0-9]{20}$/;

export function normalizeProjectUrl(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (!/\.supabase\.co$/.test(url.hostname)) return null;
  url.pathname = "";
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/$/, "");
}

export function projectRefFromUrl(value: string): string | null {
  const normalized = normalizeProjectUrl(value);
  if (!normalized) return null;
  const ref = new URL(normalized).hostname.split(".")[0];
  return PROJECT_REF.test(ref) ? ref : null;
}

export async function validateSupabaseConnection(
  input: SupabaseConnectionInput,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; projectRef?: string; error?: string }> {
  const projectUrl = normalizeProjectUrl(input.projectUrl);
  if (!projectUrl) return { ok: false, error: "invalid_project_url" };
  const projectRef = projectRefFromUrl(projectUrl);
  if (!projectRef) return { ok: false, error: "invalid_project_url" };
  if (!input.anonKey.trim()) return { ok: false, error: "missing_anon_key" };

  try {
    // Legacy anon keys are JWTs and need an Authorization header; the newer
    // sb_publishable_* keys are accepted through apikey alone.
    const headers: Record<string, string> = { apikey: input.anonKey };
    if (input.anonKey.startsWith("eyJ")) {
      headers.Authorization = `Bearer ${input.anonKey}`;
    }
    const health = await fetchImpl(`${projectUrl}/auth/v1/health`, { headers });
    if (!health.ok) {
      return { ok: false, error: `auth_health_${health.status}` };
    }
    const settings = await fetchImpl(`${projectUrl}/auth/v1/settings`, {
      headers,
    });
    if (!settings.ok) {
      return { ok: false, error: `auth_settings_${settings.status}` };
    }
    return { ok: true, projectRef };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message.slice(0, 200) : "network_error",
    };
  }
}
