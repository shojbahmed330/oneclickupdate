// Client for the native Flutter pipeline. Streaming uses fetch + SSE because
// supabase.functions.invoke buffers the whole response.

import { supabase } from "@/integrations/supabase/client";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

export type NativeEvent = { type: string } & Record<string, unknown>;

export type NativeRunRow = {
  id: string;
  status: string;
  stage: string;
  attempt: number;
  created_at?: string;
  error: Array<{ stage?: string; message?: string }> | null;
};

export type NativeBuildRow = {
  id: string;
  status: string;
  attempt: number;
  apk_url: string | null;
  error: unknown;
};

export type NativeStepRow = {
  id: string;
  step_key: string;
  label: string;
  status: string;
  detail: string | null;
};

export type NativePlanStep = {
  id: string;
  step_key: string;
  label: string;
  status: string;
  detail: string | null;
  step_order: number;
};

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in to build a native app.");
  return {
    "Content-Type": "application/json",
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${token}`,
  };
}

export async function startNativeRun(args: {
  projectId: string;
  prompt: string;
  signal?: AbortSignal;
  onEvent: (event: NativeEvent) => void;
}): Promise<{ runId: string | null; spec?: unknown; background: boolean }> {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/native-agent`, {
    method: "POST",
    headers: await authHeaders(),
    signal: args.signal,
    body: JSON.stringify({ projectId: args.projectId, prompt: args.prompt }),
  });

  if (!response.ok || !response.body) {
    const text = await response.text().catch(() => "");
    let message = text;
    try {
      const data = JSON.parse(text);
      message = String(data?.message ?? data?.error ?? text);
    } catch {
      // keep the raw response
    }
    throw new Error(message.slice(0, 400) || `Agent failed (${response.status})`);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const data = await response.json();
    return {
      runId: typeof data.runId === "string" ? data.runId : null,
      spec: data.spec,
      background: true,
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let runId: string | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      const line = frame.split("\n").find((item) => item.startsWith("data: "));
      if (!line) continue;
      const payload = line.slice(6).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const event = JSON.parse(payload) as NativeEvent;
        if (event.type === "start" && typeof event.runId === "string") {
          runId = event.runId;
        }
        args.onEvent(event);
      } catch {
        // Ignore malformed progress frames.
      }
    }
  }

  return { runId, background: false };
}

export async function provisionNativeBackend(
  projectId: string,
): Promise<{ projectRef: string; tables: string[] }> {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/native-agent`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ projectId, mode: "cloud" }),
  });
  const text = await response.text().catch(() => "");
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(text);
  } catch {
    // keep the raw response
  }
  if (!response.ok) {
    throw new Error(
      String(data?.message ?? data?.error ?? text ?? `Provision failed (${response.status})`),
    );
  }
  return {
    projectRef: String(data?.projectRef ?? ""),
    tables: Array.isArray(data?.tables) ? data.tables.map(String) : [],
  };
}

export async function triggerNativeBuild(
  projectId: string,
  runId: string,
): Promise<string> {  const response = await fetch(
    `${SUPABASE_URL}/functions/v1/trigger-native-build`,
    {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ projectId, runId }),
    },
  );
  const text = await response.text();
  if (!response.ok) throw new Error(text.slice(0, 400) || "Could not start the build");
  const data = JSON.parse(text);
  if (!data.buildId) throw new Error("Build id missing from the trigger response");
  return data.buildId as string;
}

export async function startNativeEdit(
  projectId: string,
  prompt: string,
): Promise<{ runId: string; summary?: string; seedColor?: string; changedFiles: string[] }> {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/native-agent`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ mode: "edit", projectId, prompt }),
  });
  const text = await response.text();
  if (!response.ok) {
    let message = text.slice(0, 400) || `Edit failed (${response.status})`;
    try {
      const data = JSON.parse(text);
      message = data.message ?? data.error ?? message;
    } catch {
      // keep the raw text
    }
    throw new Error(message);
  }
  return JSON.parse(text);
}

export async function getNativeRunState(runId: string): Promise<{
  run: NativeRunRow | null;
  build: NativeBuildRow | null;
  steps: NativeStepRow[];
  plan: NativePlanStep[];
}> {
  const [{ data: run }, { data: builds }] = await Promise.all([
    supabase.from("native_runs").select("*").eq("id", runId).maybeSingle(),
    supabase
      .from("native_builds")
      .select("*")
      .eq("run_id", runId)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  const build = (builds?.[0] ?? null) as NativeBuildRow | null;
  let steps: NativeStepRow[] = [];
  if (build) {
    const { data } = await supabase
      .from("native_build_steps")
      .select("*")
      .eq("build_id", build.id)
      .order("step_order", { ascending: true });
    steps = (data ?? []) as NativeStepRow[];
  }

  let plan: NativePlanStep[] = [];
  const { data: planRows } = await supabase
    .from("native_plan_steps")
    .select("*")
    .eq("run_id", runId)
    .order("step_order", { ascending: true });
  plan = (planRows ?? []) as NativePlanStep[];

  return { run: (run ?? null) as NativeRunRow | null, build, steps, plan };
}
