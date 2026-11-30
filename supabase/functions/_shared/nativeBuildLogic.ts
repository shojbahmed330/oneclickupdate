// Pure decision logic for the native build webhook. Keeping it free of Deno
// and Supabase imports lets the webhook tests run fast and deterministic.

export type NativeBuildError = {
  stage: string;
  message: string;
  raw?: string;
};

export type NativeBuildEvent = {
  build_id: string;
  event: "step_start" | "step_done" | "step_fail" | "build_done" | "build_failed";
  step_key?: string;
  detail?: string;
  error?: { stage?: string; message?: string; raw?: string };
  apk_url?: string;
  aab_url?: string;
  apk_path?: string;
  apk_size_bytes?: number;
};

export type BuildTransitionContext = {
  attempt: number;
  maxAttempts: number;
  buildStatus: string;
};

export type BuildTransition = {
  duplicate?: true;
  buildStatus?: "running" | "ready" | "failed";
  step?: {
    key: string;
    status: "running" | "done" | "failed";
    detail?: string;
  };
  runStatus?: "building" | "repairing" | "ready" | "failed";
  apkUrl?: string;
  aabUrl?: string;
  error?: NativeBuildError[];
};

const FINAL_BUILD_STATUSES = new Set(["ready", "failed", "cancelled"]);

/** Attempts remaining means the repair factory gets another pass. */
export function decideAfterFailure(
  attempt: number,
  maxAttempts: number,
): "repairing" | "failed" {
  return attempt < maxAttempts ? "repairing" : "failed";
}

export function toBuildErrors(event: NativeBuildEvent): NativeBuildError[] {
  const stage = event.error?.stage || event.step_key || "build";
  const message = event.error?.message || event.detail || "Build failed";
  const raw = event.error?.raw;
  return [raw ? { stage, message, raw } : { stage, message }];
}

export function planBuildTransition(
  event: NativeBuildEvent,
  ctx: BuildTransitionContext,
): BuildTransition {
  if (FINAL_BUILD_STATUSES.has(ctx.buildStatus)) return { duplicate: true };

  switch (event.event) {
    case "step_start":
    case "step_done": {
      if (!event.step_key) return {};
      return {
        step: {
          key: event.step_key,
          status: event.event === "step_start" ? "running" : "done",
          ...(event.detail ? { detail: event.detail } : {}),
        },
        buildStatus: "running",
      };
    }

    case "step_fail": {
      if (!event.step_key) return {};
      return {
        step: {
          key: event.step_key,
          status: "failed",
          ...(event.detail ? { detail: event.detail } : {}),
        },
        buildStatus: "failed",
        runStatus: decideAfterFailure(ctx.attempt, ctx.maxAttempts),
        error: toBuildErrors(event),
      };
    }

    case "build_done":
      return {
        buildStatus: "ready",
        runStatus: "ready",
        ...(event.apk_url ? { apkUrl: event.apk_url } : {}),
        ...(event.aab_url ? { aabUrl: event.aab_url } : {}),
      };

    case "build_failed":
      return {
        buildStatus: "failed",
        runStatus: decideAfterFailure(ctx.attempt, ctx.maxAttempts),
        error: toBuildErrors(event),
      };
  }
}
