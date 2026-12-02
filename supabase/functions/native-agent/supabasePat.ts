// Validates a user's Supabase personal access token against the Management API.
// The token is used once per request and is never logged or returned.

export async function validatePatAccess(
  projectRef: string,
  pat: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; status?: number; error?: string }> {
  if (!/^[a-z0-9]{20}$/.test(projectRef)) {
    return { ok: false, error: "invalid_project_ref" };
  }
  if (!pat.trim()) return { ok: false, error: "missing_pat" };

  try {
    const response = await fetchImpl(
      `https://api.supabase.com/v1/projects/${projectRef}`,
      { headers: { Authorization: `Bearer ${pat}` } },
    );
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: response.status === 401 || response.status === 403
          ? "pat_forbidden"
          : `management_${response.status}`,
      };
    }
    return { ok: true, status: response.status };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message.slice(0, 200) : "network_error",
    };
  }
}
