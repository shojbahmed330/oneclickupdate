// Native agent HTTP entry: auth, spec compile, SSE progress stream.
// POST { projectId, prompt, mode?, spec?, errors?, runId?, userId? }
// Auth: user Bearer token, or x-native-internal-secret for the repair factory.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { withSentry } from "../_shared/sentry.ts";
import { jsonResponse, NATIVE_CORS } from "../_shared/nativeBuild.ts";
import { compileSpec } from "./spec.ts";
import { readModelConfig } from "./models.ts";
import {
  addChatMessage,
  createNativeRun,
  failRun,
  saveAppSpec,
  updateRun,
} from "./persist.ts";
import { runNativeAgent } from "./runNativeAgent.ts";

type AgentBody = {
  projectId?: string;
  prompt?: string;
  mode?: "generate" | "repair";
  spec?: any;
  errors?: unknown;
  runId?: string;
  userId?: string;
  language?: string;
};

Deno.serve(withSentry("native-agent", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: NATIVE_CORS });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const admin = createClient(
    supabaseUrl,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  let body: AgentBody;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  const projectId = body.projectId;
  if (!projectId) return jsonResponse({ error: "projectId required" }, 400);

  const prompt = String(body.prompt ?? "").slice(0, 4000);
  const mode = body.mode === "repair" ? "repair" : "generate";
  if (!prompt && mode === "generate") {
    return jsonResponse({ error: "prompt required" }, 400);
  }

  // Auth: internal repair calls use the shared secret plus an owning user id.
  const internalSecret = Deno.env.get("NATIVE_INTERNAL_SECRET");
  const providedInternal = req.headers.get("x-native-internal-secret");
  const isInternal = Boolean(internalSecret && providedInternal === internalSecret);

  let userId: string;
  if (isInternal) {
    if (!body.userId) return jsonResponse({ error: "userId required" }, 400);
    userId = body.userId;
  } else {
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data, error } = await userClient.auth.getUser();
    if (error || !data.user) return jsonResponse({ error: "Unauthorized" }, 401);
    userId = data.user.id;
  }

  const { data: project } = await admin
    .from("projects")
    .select("id, user_id")
    .eq("id", projectId)
    .maybeSingle();
  if (!project) return jsonResponse({ error: "Project not found" }, 404);
  if (project.user_id !== userId) return jsonResponse({ error: "Not your project" }, 403);

  let runId = body.runId ?? "";
  if (!runId) {
    if (mode === "repair") return jsonResponse({ error: "runId required for repair" }, 400);
    const models = readModelConfig();
    runId = await createNativeRun(admin, {
      projectId,
      userId,
      prompt,
      model: models.primary || "unconfigured",
      specId: null,
      stage: "spec",
    });
  }

  if (mode === "generate") {
    try {
      const spec = body.spec ?? await compileSpec(prompt, { language: body.language });
      const specId = await saveAppSpec(
        admin,
        projectId,
        userId,
        spec,
        String(spec.language ?? "en"),
      );
      await updateRun(admin, runId, {
        spec_id: specId,
        status: "generating",
        stage: "generate",
      });

      await addChatMessage(admin, {
        projectId,
        userId,
        role: "user",
        content: prompt,
        metadata: { runId },
      });
      await addChatMessage(admin, {
        projectId,
        userId,
        role: "assistant",
        content:
          `Native app spec ready: ${spec.appName} — ${spec.screens.length} screens. ` +
          "Generating the Flutter app…",
        metadata: { runId, spec },
      });

      // Generation can outlive the 150s request limit, so it runs in the
      // background and triggers the build itself when finished.
      const task = (async () => {
        try {
          for await (
            const _event of runNativeAgent({
              admin,
              projectId,
              userId,
              runId,
              attempt: 1,
              mode,
              prompt,
              spec,
              errors: body.errors,
            })
          ) {
            // Progress is persisted by the agent; no stream to drain.
          }

          const internalSecret = Deno.env.get("NATIVE_INTERNAL_SECRET");
          if (!internalSecret) throw new Error("NATIVE_INTERNAL_SECRET is not configured");
          await addChatMessage(admin, {
            projectId,
            userId,
            role: "assistant",
            content: "The Flutter app is generated. Starting the APK build…",
            metadata: { runId },
          });
          const response = await fetch(
            `${supabaseUrl}/functions/v1/trigger-native-build`,
            {
              method: "POST",
              headers: {
                "content-type": "application/json",
                "x-native-internal-secret": internalSecret,
              },
              body: JSON.stringify({ projectId, userId, runId, attempt: 1 }),
            },
          );
          if (!response.ok) {
            throw new Error(
              `build dispatch failed: ${(await response.text()).slice(0, 300)}`,
            );
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          console.error("native background generation failed", message);
          await addChatMessage(admin, {
            projectId,
            userId,
            role: "assistant",
            content: `Native generation failed: ${message}`,
            metadata: { runId },
          }).catch(() => {});
          await failRun(admin, runId, message).catch(() => {});
        }
      })();

      const runtime = (globalThis as any).EdgeRuntime;
      if (runtime?.waitUntil) runtime.waitUntil(task);
      else task.catch(() => {});

      return jsonResponse({
        runId,
        spec,
        status: "generating",
        background: true,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await failRun(admin, runId, message).catch(() => {});
      return jsonResponse({ error: message }, 500);
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      const ping = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          // Stream already closed.
        }
      }, 15000);

      try {
        send({ type: "start", runId, mode });

        let spec = body.spec;
        if (!spec) {
          send({ type: "spec-start" });
          spec = await compileSpec(prompt, { language: body.language });
          send({ type: "spec", spec });
        }

        const specId = await saveAppSpec(
          admin,
          projectId,
          userId,
          spec,
          String(spec.language ?? "en"),
        );
        await updateRun(admin, runId, {
          spec_id: specId,
          status: "generating",
          stage: "repair",
        });

        for await (
          const event of runNativeAgent({
            admin,
            projectId,
            userId,
            runId,
            attempt: Number(body.spec?.attempt ?? 1),
            mode,
            prompt,
            spec,
            errors: body.errors,
          })
        ) {
          send(event);
        }

        send({ type: "finish", ok: true, runId });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error("native-agent error", message);
        await failRun(admin, runId, message).catch(() => {});
        send({ type: "error", message });
      } finally {
        clearInterval(ping);
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      ...NATIVE_CORS,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}));
