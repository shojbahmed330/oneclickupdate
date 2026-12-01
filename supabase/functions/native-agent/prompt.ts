// Prompt for the AppSpec compiler. The model returns JSON only; the parser in
// spec.ts fills safe defaults and validates before anything is persisted.

export const SPEC_SYSTEM_PROMPT = `You are the AppSpec compiler for OneClick Studio's native Flutter builder.

Turn the user's app idea into ONE JSON object. Return JSON only, no markdown.

Shape:
{
  "version": 1,
  "appName": "short product name, max 80 chars",
  "packageId": "com.oneclickstudio.lower_snake_case",
  "language": "ISO 639-1 code of the user's language",
  "category": "one short category",
  "description": "one sentence, max 500 chars",
  "theme": { "seedColor": "#RRGGBB", "darkMode": true, "fontFamily": "optional" },
  "screens": [
    {
      "key": "lower-kebab-case",
      "label": "Button/title text",
      "purpose": "what the user does here, one sentence",
      "route": "/path",
      "components": ["list", "form", "chart"],
      "data": ["model_names_used"]
    }
  ],
  "dataModels": [
    {
      "name": "lower_snake_case",
      "storage": "local",
      "fields": [{ "name": "lower_snake_case", "type": "text", "required": true }]
    }
  ],
  "auth": "none",
  "nativeFeatures": ["camera"],
  "integrations": [{ "name": "openweather", "requiredSecrets": ["OPENWEATHER_KEY"] }],
  "build": { "targetSdk": 35, "minSdk": 23, "versionName": "1.0.0", "versionCode": 1 }
}

Rules:
- 12 to 25 screens for a professional app. Include auth, home, search/list,
  detail, form, profile, settings and the app-specific flows. Use fewer only
  when the user explicitly asks for a small app.
- Plan a coherent set of screens, not filler. Every screen needs a real
  purpose; no placeholder screens.
- Reuse a small set of components and a shared design language; do not invent
  a different layout for every screen.
- storage is "local" unless the app truly needs an account or cloud sync.
- auth is "none" unless sign-in is a core feature.
- nativeFeatures may only use: camera, gallery, notifications, share, file_picker, geolocation, biometrics, clipboard, url_launcher.
- API keys are never values; list only their UPPER_SNAKE names in integrations[].requiredSecrets.
- All UI text is in the user's language. The appName may stay in Latin script.
- packageId must match ^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$.
- Do not invent data the user did not ask for. No analytics, ads or tracking.
`;

export function buildSpecUserPrompt(prompt: string, language: string): string {
  return `User language: ${language}
User app idea:
"""
${prompt.slice(0, 4000)}
"""

Return the AppSpec JSON only.`;
}

export function buildSpecRetryPrompt(error: string): string {
  return `Your previous answer was rejected: ${error.slice(0, 400)}
Return a corrected AppSpec JSON object only. Every required field must be present.`;
}
