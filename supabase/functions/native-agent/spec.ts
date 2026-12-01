// AppSpec compiler: prompt -> validated AppSpec. JSON-only generation with a
// single retry, then a deterministic 3-screen fallback. Language and package
// rules are local so a model can never invent an invalid Android id.

import { z } from "https://esm.sh/zod@3.23.8";

import type { AppSpec } from "../_shared/nativeTypes.ts";
import { requireModelConfig, type ModelConfig } from "./models.ts";
import {
  buildSpecRetryPrompt,
  buildSpecUserPrompt,
  SPEC_SYSTEM_PROMPT,
} from "./prompt.ts";

const PACKAGE_ID = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

export const NATIVE_FEATURES = [
  "camera",
  "gallery",
  "notifications",
  "share",
  "file_picker",
  "geolocation",
  "biometrics",
  "clipboard",
  "url_launcher",
] as const;

const screenSchema = z.object({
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
});

const appSpecSchema = z.object({
  version: z.literal(1),
  appName: z.string().min(1).max(80),
  packageId: z.string().regex(PACKAGE_ID),
  language: z.string().min(2).max(20),
  category: z.string().min(1).max(80),
  archetype: z.string().min(1).max(40).default("custom"),
  description: z.string().max(500).default(""),
  theme: z.object({
    seedColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    darkMode: z.boolean(),
    fontFamily: z.string().max(80).optional(),
  }),
  screens: z.array(screenSchema).min(1).max(30),
  dataModels: z.array(z.object({
    name: z.string().regex(/^[a-z][a-z0-9_]*$/),
    storage: z.enum(["local", "supabase"]),
    fields: z.array(z.object({
      name: z.string().regex(/^[a-z][a-z0-9_]*$/),
      type: z.string().min(1).max(40),
      required: z.boolean(),
    })).min(1),
  })).default([]),
  auth: z.enum(["none", "email", "supabase"]),
  nativeFeatures: z.array(z.string()).default([]).refine(
    (features) => features.every((feature) =>
      (NATIVE_FEATURES as readonly string[]).includes(feature)
    ),
    "unsupported native feature",
  ),
  integrations: z.array(z.object({
    name: z.string().min(1).max(80),
    requiredSecrets: z.array(z.string().regex(/^[A-Z][A-Z0-9_]*$/)).default([]),
  })).default([]),
  build: z.object({
    targetSdk: z.number().int().min(23).max(40),
    minSdk: z.number().int().min(21).max(35),
    versionName: z.string().regex(/^\d+\.\d+\.\d+$/),
    versionCode: z.number().int().positive(),
  }),
});

const SCRIPTS: Array<[RegExp, string]> = [
  [/[\u0980-\u09FF]/, "bn"],
  [/[\u0600-\u06FF]/, "ar"],
  [/[\u0900-\u097F]/, "hi"],
];

export function detectLanguage(prompt: string): string {
  for (const [pattern, code] of SCRIPTS) {
    if (pattern.test(prompt)) return code;
  }
  return "en";
}

export function toPackageId(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);

  if (!slug) return "com.oneclickstudio.app";
  return `com.oneclickstudio.${/^[a-z]/.test(slug) ? slug : `app_${slug}`}`;
}

export function validateAppSpec(value: unknown): AppSpec {
  return appSpecSchema.parse(value) as AppSpec;
}

function extractJson(raw: string): string {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new Error("Model response did not contain a JSON object");
  }
  return raw.slice(start, end + 1);
}

function withDefaults(input: Record<string, any>, prompt: string): AppSpec {
  const appName = typeof input.appName === "string" && input.appName.trim()
    ? input.appName.trim().slice(0, 80)
    : "My App";
  const seedColor = /^#[0-9a-fA-F]{6}$/.test(String(input.theme?.seedColor ?? ""))
    ? String(input.theme.seedColor)
    : "#6750A4";
  const language = typeof input.language === "string" && input.language.length >= 2
    ? input.language.slice(0, 20)
    : detectLanguage(prompt);

  const screens = Array.isArray(input.screens)
    ? input.screens.map((screen: any, index: number) => {
      const key = typeof screen?.key === "string" && /^[a-z][a-z0-9-]*$/.test(screen.key)
        ? screen.key
        : `screen-${index + 1}`;
      const fallbackRoute = index === 0 ? "/" : `/${key}`;
      return {
        key,
        label: String(screen?.label ?? `Screen ${index + 1}`).slice(0, 80),
        purpose: String(screen?.purpose ?? "Use this screen.").slice(0, 300),
        route: typeof screen?.route === "string" && screen.route.startsWith("/")
          ? screen.route
          : fallbackRoute,
        components: Array.isArray(screen?.components)
          ? screen.components.map(String)
          : [],
        data: Array.isArray(screen?.data) ? screen.data.map(String) : [],
        sections: Array.isArray(screen?.sections)
          ? screen.sections.map(String)
          : [],
        states: Array.isArray(screen?.states)
          ? screen.states.map(String)
          : [],
        actions: Array.isArray(screen?.actions)
          ? screen.actions.map(String)
          : [],
        navigation: Array.isArray(screen?.navigation)
          ? screen.navigation.map(String)
          : [],
        tests: Array.isArray(screen?.tests) ? screen.tests.map(String) : [],
      };
    })
    : [];

  const nativeFeatures = Array.isArray(input.nativeFeatures)
    ? input.nativeFeatures
      .map(String)
      .filter((feature: string) =>
        (NATIVE_FEATURES as readonly string[]).includes(feature)
      )
    : [];

  return {
    version: 1,
    appName,
    packageId: PACKAGE_ID.test(String(input.packageId ?? ""))
      ? String(input.packageId)
      : toPackageId(appName),
    language,
    category: String(input.category ?? "general").slice(0, 80),
    archetype: String(input.archetype ?? "custom").slice(0, 40),
    description: String(input.description ?? "").slice(0, 500),
    theme: {
      seedColor,
      darkMode: Boolean(input.theme?.darkMode),
      ...(typeof input.theme?.fontFamily === "string"
        ? { fontFamily: input.theme.fontFamily.slice(0, 80) }
        : {}),
    },
    screens,
    dataModels: Array.isArray(input.dataModels)
      ? input.dataModels.map((model: any) => ({
        name: String(model?.name ?? "items"),
        storage: model?.storage === "supabase" ? "supabase" : "local",
        fields: Array.isArray(model?.fields)
          ? model.fields.map((field: any) => ({
            name: String(field?.name ?? "value"),
            type: String(field?.type ?? "text"),
            required: Boolean(field?.required),
          }))
          : [],
      }))
      : [],
    auth: ["none", "email", "supabase"].includes(input.auth) ? input.auth : "none",
    nativeFeatures,
    integrations: Array.isArray(input.integrations)
      ? input.integrations.map((integration: any) => ({
        name: String(integration?.name ?? "integration").slice(0, 80),
        requiredSecrets: Array.isArray(integration?.requiredSecrets)
          ? integration.requiredSecrets.map(String).filter((secret: string) =>
            /^[A-Z][A-Z0-9_]*$/.test(secret)
          )
          : [],
      }))
      : [],
    build: {
      targetSdk: Number(input.build?.targetSdk ?? 35),
      minSdk: Number(input.build?.minSdk ?? 23),
      versionName: String(input.build?.versionName ?? "1.0.0"),
      versionCode: Number(input.build?.versionCode ?? 1),
    },
  } as AppSpec;
}

export function parseSpecJson(raw: string, prompt: string): AppSpec {
  const parsed = JSON.parse(extractJson(raw));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("AppSpec must be a JSON object");
  }
  return appSpecSchema.parse(withDefaults(parsed, prompt)) as AppSpec;
}

export function buildFallbackSpec(prompt: string): AppSpec {
  return appSpecSchema.parse({
    version: 1,
    appName: "My App",
    packageId: "com.oneclickstudio.my_app",
    language: detectLanguage(prompt),
    category: "general",
    description: prompt.slice(0, 200),
    theme: { seedColor: "#6750A4", darkMode: false },
    screens: [
      {
        key: "home",
        label: "Home",
        purpose: "See the main content of the app.",
        route: "/",
        components: ["list"],
        data: [],
      },
      {
        key: "details",
        label: "Details",
        purpose: "Review one item in detail.",
        route: "/details",
        components: ["detail"],
        data: [],
      },
      {
        key: "settings",
        label: "Settings",
        purpose: "Adjust the app preferences.",
        route: "/settings",
        components: ["form"],
        data: [],
      },
    ],
    dataModels: [],
    auth: "none",
    nativeFeatures: [],
    integrations: [],
    build: { targetSdk: 35, minSdk: 23, versionName: "1.0.0", versionCode: 1 },
  }) as AppSpec;
}

export type CompileSpecOptions = {
  language?: string;
  models?: Partial<ModelConfig>;
  fetchImpl?: typeof fetch;
};

async function callOpenRouter(
  model: string,
  messages: Array<{ role: string; content: string }>,
  fetchImpl: typeof fetch,
): Promise<string> {
  const response = await fetchImpl("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${Deno.env.get("OPENROUTER_API_KEY") ?? ""}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://oneclickupdate.vercel.app",
      "X-Title": "OneClick Native Spec",
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.2,
      max_tokens: 6000,
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`OpenRouter ${response.status}: ${text.slice(0, 300)}`);
  }
  const data = await response.json();
  return String(data?.choices?.[0]?.message?.content ?? "");
}

export async function compileSpec(
  prompt: string,
  options: CompileSpecOptions = {},
): Promise<AppSpec> {
  const models = requireModelConfig(options.models);
  const fetchImpl = options.fetchImpl ?? fetch;

  if (!options.fetchImpl && !Deno.env.get("OPENROUTER_API_KEY")) {
    throw new Error("OPENROUTER_API_KEY is not configured");
  }

  const language = options.language ?? detectLanguage(prompt);
  const messages = [
    { role: "system", content: SPEC_SYSTEM_PROMPT },
    { role: "user", content: buildSpecUserPrompt(prompt, language) },
  ];

  try {
    const first = await callOpenRouter(models.primary, messages, fetchImpl);
    return parseSpecJson(first, prompt);
  } catch (firstError) {
    try {
      const retryMessages = [
        ...messages,
        { role: "user", content: buildSpecRetryPrompt(String(firstError)) },
      ];
      const second = await callOpenRouter(
        models.fallback || models.primary,
        retryMessages,
        fetchImpl,
      );
      return parseSpecJson(second, prompt);
    } catch {
      return buildFallbackSpec(prompt);
    }
  }
}
