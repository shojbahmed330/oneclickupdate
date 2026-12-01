import { z } from "zod";

/**
 * Native Flutter app specification. This is the contract between the spec
 * compiler, the native agent and the Flutter base project.
 */
export const appSpecSchema = z.object({
  version: z.literal(1),
  appName: z.string().min(1).max(80),
  packageId: z
    .string()
    .regex(
      /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/,
      "packageId must be a valid Android application id (e.g. com.oneclickstudio.habit_tracker)",
    ),
  language: z.string().min(2).max(20),
  category: z.string().min(1).max(80),
  archetype: z.string().min(1).max(40).default("custom"),
  description: z.string().max(500).default(""),
  theme: z.object({
    seedColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    darkMode: z.boolean(),
    fontFamily: z.string().max(80).optional(),
  }),
  screens: z
    .array(
      z.object({
        key: z.string().regex(/^[a-z][a-z0-9-]*$/),
        label: z.string().min(1).max(80),
        purpose: z.string().min(1).max(300),
        route: z.string().regex(/^\/[A-Za-z0-9\-/:_]*$/),
        components: z.array(z.string()).default([]),
        data: z.array(z.string()).default([]),
        sections: z.array(z.string()).default([]),
        states: z.array(z.string()).default([]),
        actions: z.array(z.string()).default([]),
        navigation: z.array(z.string()).default([]),
        tests: z.array(z.string()).default([]),
      }),
    )
    .min(1)
    .max(30),
  dataModels: z
    .array(
      z.object({
        name: z.string().regex(/^[a-z][a-z0-9_]*$/),
        storage: z.enum(["local", "supabase"]),
        fields: z
          .array(
            z.object({
              name: z.string().regex(/^[a-z][a-z0-9_]*$/),
              type: z.string().min(1).max(40),
              required: z.boolean(),
            }),
          )
          .min(1),
      }),
    )
    .default([]),
  auth: z.enum(["none", "email", "supabase"]),
  nativeFeatures: z.array(z.string()).default([]),
  integrations: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        requiredSecrets: z
          .array(z.string().regex(/^[A-Z][A-Z0-9_]*$/))
          .default([]),
      }),
    )
    .default([]),
  build: z.object({
    targetSdk: z.number().int().min(23).max(40),
    minSdk: z.number().int().min(21).max(35),
    versionName: z.string().regex(/^\d+\.\d+\.\d+$/),
    versionCode: z.number().int().positive(),
  }),
});

export type AppSpec = z.infer<typeof appSpecSchema>;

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
