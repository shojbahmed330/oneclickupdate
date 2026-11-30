// Supabase tools are deferred in v1: native apps are local-first by policy, so
// the agent cannot create cloud tables or run SQL.

export function supabaseSchemaTool(): Record<string, unknown> {
  return {
    enabled: false,
    message:
      "Cloud Supabase storage is not enabled for native v1. Keep data local with Drift.",
  };
}

export function supabaseSqlTool(): Record<string, unknown> {
  return {
    enabled: false,
    message:
      "Running SQL is not available in native v1. Local-first Drift storage only.",
  };
}
