// Shared types for the native Flutter pipeline. Keep this in sync with
// src/lib/native/types.ts (the frontend mirror).

export type AppSpec = {
  version: 1;
  appName: string;
  packageId: string;
  language: string;
  category: string;
  archetype?: string;
  description: string;
  theme: {
    seedColor: string;
    darkMode: boolean;
    fontFamily?: string;
  };
  screens: Array<{
    key: string;
    label: string;
    purpose: string;
    route: string;
    components: string[];
    data: string[];
    /** Screen contract: required layout sections, e.g. ["appBar","list","checkoutBar"]. */
    sections?: string[];
    /** Required UI states, e.g. ["loading","empty","error","content"]. */
    states?: string[];
    /** Required actions, e.g. ["Add to cart", "Checkout -> /checkout"]. */
    actions?: string[];
    navigation?: string[];
    tests?: string[];
  }>;
  dataModels: Array<{
    name: string;
    storage: "local" | "supabase";
    fields: Array<{
      name: string;
      type: string;
      required: boolean;
    }>;
  }>;
  auth: "none" | "email" | "supabase";
  nativeFeatures: string[];
  integrations: Array<{
    name: string;
    requiredSecrets: string[];
  }>;
  build: {
    targetSdk: number;
    minSdk: number;
    versionName: string;
    versionCode: number;
  };
};

export type NativeRunStatus =
  | "queued"
  | "spec"
  | "generating"
  | "building"
  | "repairing"
  | "ready"
  | "failed"
  | "cancelled";

export type NativeBuildStatus = "queued" | "running" | "ready" | "failed" | "cancelled";

export type NativeBuildError = {
  stage: "pub_get" | "analyze" | "test" | "build" | "sign" | "upload";
  file?: string;
  line?: number;
  column?: number;
  code?: string;
  message: string;
  raw?: string;
};

export type RepairPolicy = {
  maxBuildAttempts: number;
  maxTestAttempts: number;
  maxRuntimeAttempts: number;
  maxTotalAttempts: number;
  maxMinutes: number;
  maxTokens: number;
};

export type NativeRun = {
  id: string;
  project_id: string;
  user_id: string;
  spec_id: string | null;
  status: NativeRunStatus;
  stage: string;
  attempt: number;
  max_attempts: number;
  prompt: string;
  model: string | null;
  error: NativeBuildError[] | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
};

export type NativeBuild = {
  id: string;
  run_id: string | null;
  project_id: string;
  user_id: string;
  attempt: number;
  status: NativeBuildStatus;
  target: string;
  apk_url: string | null;
  aab_url: string | null;
  log_url: string | null;
  error: NativeBuildError[] | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  updated_at: string;
};

export type NativeBuildStepStatus = "pending" | "running" | "done" | "failed" | "skipped";

export type NativeBuildStep = {
  id: string;
  build_id: string;
  step_key: string;
  label: string;
  status: NativeBuildStepStatus;
  detail: string | null;
  step_order: number;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
};

export type RepairEvent = {
  id: string;
  run_id: string;
  attempt: number;
  stage: string;
  error: NativeBuildError[] | null;
  action: "retry" | "fallback" | "stop";
  reason: string;
  model: string | null;
  created_at: string;
};

export type NativeCheckpoint = {
  id: string;
  run_id: string;
  project_id: string;
  user_id: string;
  attempt: number;
  files: Record<string, string>;
  created_at: string;
};
