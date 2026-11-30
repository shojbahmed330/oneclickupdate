// Model configuration for the native agent. Slugs come from the environment
// (never hardcoded) so a dead OpenRouter model can be rotated without a deploy
// of guessed values.

export type ModelConfig = {
  primary: string;
  fallback: string;
};

export function readModelConfig(): ModelConfig {
  return {
    primary: (Deno.env.get("NATIVE_AGENT_MODEL") ?? "").trim(),
    fallback: (Deno.env.get("NATIVE_AGENT_FALLBACK_MODEL") ?? "").trim(),
  };
}

/**
 * Merges an explicit override with the environment. An explicit empty primary
 * still fails, so a missing deployment secret is loud instead of silent.
 */
export function requireModelConfig(override?: Partial<ModelConfig>): ModelConfig {
  const merged: ModelConfig = { ...readModelConfig(), ...(override ?? {}) };
  if (!merged.primary) {
    throw new Error(
      "NATIVE_AGENT_MODEL is not configured. Set it to the OpenRouter model id for the native agent.",
    );
  }
  return merged;
}
