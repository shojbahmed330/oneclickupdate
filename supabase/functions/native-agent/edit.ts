// Deterministic edit engine for native projects. A theme-colour change never
// sends project code to a model: it updates the spec seed colour, rewrites
// lib/app/theme.dart, and triggers a rebuild.

import { parseColor } from "./colors.ts";
import {
  addChatMessage,
  createNativeRun,
  saveAppSpec,
  saveProjectFiles,
  updateRun,
} from "./persist.ts";
import type { Workspace } from "./tools/fs.ts";

export class EditUnsupported extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EditUnsupported";
  }
}

export type ThemeEditInput = {
  projectId: string;
  userId: string;
  prompt: string;
  spec: Record<string, unknown>;
  workspace: Workspace;
  supabaseUrl: string;
  internalSecret: string;
};

export type ThemeEditResult = {
  runId: string;
  seedColor: string;
  spec: Record<string, unknown>;
  changedFiles: string[];
  buildStarted: boolean;
};

const THEME_PATH = "lib/app/theme.dart";

/** Apply a global seed-colour change and start the APK rebuild. */
export async function applyThemeEdit(
  admin: any,
  input: ThemeEditInput,
): Promise<ThemeEditResult> {
  const seedColor = parseColor(input.prompt);
  if (!seedColor) {
    throw new EditUnsupported(
      "I can change the app's theme colour right now. Screen and layout edits are the next step.",
    );
  }

  const theme = input.workspace.get(THEME_PATH);
  if (!theme) {
    throw new EditUnsupported("This project has no theme.dart yet; finish the first generation first.");
  }
  const argb = `0xFF${seedColor.slice(1).toUpperCase()}`;
  const nextTheme = theme.replace(
    /kSeedColor\s*=\s*Color\(0x[0-9A-Fa-f]{8}\)/,
    `kSeedColor = Color(${argb})`,
  );
  if (nextTheme === theme) {
    throw new EditUnsupported("Could not find the seed colour in theme.dart.");
  }

  const spec: Record<string, unknown> = {
    ...input.spec,
    theme: {
      ...((input.spec.theme ?? {}) as Record<string, unknown>),
      seedColor,
    },
  };
  const specId = await saveAppSpec(
    admin,
    input.projectId,
    input.userId,
    spec,
    String(spec.language ?? "en"),
  );

  input.workspace.set(THEME_PATH, nextTheme);
  await saveProjectFiles(admin, input.projectId, input.userId, input.workspace);

  const runId = await createNativeRun(admin, {
    projectId: input.projectId,
    userId: input.userId,
    prompt: input.prompt,
    model: "theme-edit",
    specId,
    stage: "edit",
  });
  await updateRun(admin, runId, {
    status: "building",
    stage: "build",
    spec_id: specId,
  });

  await addChatMessage(admin, {
    projectId: input.projectId,
    userId: input.userId,
    role: "user",
    content: input.prompt,
    metadata: { runId, edit: "theme" },
  });

  let buildStarted = false;
  let detail = "";
  try {
    const response = await fetch(`${input.supabaseUrl}/functions/v1/trigger-native-build`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-native-internal-secret": input.internalSecret,
      },
      body: JSON.stringify({
        projectId: input.projectId,
        userId: input.userId,
        runId,
        attempt: 1,
      }),
    });
    buildStarted = response.ok;
    if (!response.ok) detail = (await response.text()).slice(0, 300);
  } catch (error) {
    detail = error instanceof Error ? error.message : String(error);
  }

  if (!buildStarted) {
    const message = `The theme changed, but the APK build could not start: ${detail || "unknown error"}`;
    await updateRun(admin, runId, {
      status: "failed",
      error: [{ stage: "build", message }],
      finished_at: new Date().toISOString(),
    });
    await addChatMessage(admin, {
      projectId: input.projectId,
      userId: input.userId,
      role: "assistant",
      content: message,
      metadata: { runId, edit: "theme" },
    }).catch(() => {});
    throw new Error(message);
  }

  await addChatMessage(admin, {
    projectId: input.projectId,
    userId: input.userId,
    role: "assistant",
    content:
      `Theme colour changed to ${seedColor}. Everything else stays as it is — rebuilding the APK now.`,
    metadata: { runId, edit: "theme", seedColor },
  });

  return {
    runId,
    seedColor,
    spec,
    changedFiles: [THEME_PATH],
    buildStarted,
  };
}
