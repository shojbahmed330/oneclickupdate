import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Send, Smartphone } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { NativePlanChecklist } from "@/components/native/NativePlanChecklist";
import { NativeStatusCard } from "@/components/native/NativeStatusCard";
import { useNativeRun } from "@/hooks/useNativeRun";
import { startNativeEdit, triggerNativeBuild } from "@/lib/native/api";

type ChatRow = {
  id: string;
  role: string;
  content: string;
  created_at: string;
};

const BUILD_COMMAND =
  /\b(build|make|create|generate|banao|banai|banate)\b[\s\S]{0,30}\bapk\b|\bapk\b[\s\S]{0,30}\b(build|banao|banai|banate)\b/i;

/** Native projects get their own chat: every message is a change request. */
export function NativeChatPanel({
  projectId,
  initialRunId,
}: {
  projectId: string;
  initialRunId?: string | null;
}) {
  const [messages, setMessages] = useState<ChatRow[]>([]);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { setRunId, state, refresh } = useNativeRun(projectId, initialRunId);

  const loadMessages = useCallback(async () => {
    const { data } = await supabase
      .from("chat_messages")
      .select("id,role,content,created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true })
      .limit(200);
    setMessages((data ?? []) as ChatRow[]);
  }, [projectId]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  const active = ["spec", "generating", "building", "repairing"].includes(
    state?.run?.status ?? "",
  );

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      void loadMessages();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [active, loadMessages]);

  useEffect(() => {
    if (["ready", "failed", "code_ready"].includes(state?.run?.status ?? "")) {
      void loadMessages();
    }
  }, [state?.run?.status, loadMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, state?.run?.status]);

  const build = async () => {
    if (!state?.run || building) return;
    if (state.run.status === "ready") {
      setError("The APK is already ready. Use Download APK above.");
      return;
    }
    if (state.run.status !== "code_ready") {
      setError("The app is not ready to build yet.");
      return;
    }
    setBuilding(true);
    setError(null);
    try {
      await triggerNativeBuild(projectId, state.run.id);
      await refresh();
      window.setTimeout(() => void loadMessages(), 1200);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBuilding(false);
    }
  };

  const send = async () => {
    const clean = prompt.trim();
    if (!clean || busy || building || active) return;
    if (BUILD_COMMAND.test(clean)) {
      setPrompt("");
      await build();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await startNativeEdit(projectId, clean);
      setPrompt("");
      setRunId(result.runId);
      await refresh();
      window.setTimeout(() => void loadMessages(), 1200);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border/60 px-4 py-2.5">
        <Smartphone size={15} className="text-primary" />
        <p className="text-sm font-medium">Native Flutter chat</p>
        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
          APK
        </span>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <div className="rounded-xl border border-dashed border-border/60 p-4 text-xs text-muted-foreground">
            Describe the app or a change. Example: “Make the theme dark navy blue.”
            Only the affected files are rewritten; the project is never recreated.
            <p className="mt-2 text-primary">
              To use your connected Supabase, say: “Use Supabase for login and all data.”
            </p>
          </div>
        )}

        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${
                message.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "border border-border/60 bg-card text-foreground"
              }`}
            >
              {message.content}
            </div>
          </div>
        ))}

        {active && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 size={13} className="animate-spin" />
            Working — this can take a few minutes.
          </p>
        )}
        <div ref={endRef} />
      </div>

      <div className="space-y-2 border-t border-border/60 p-3" data-tour="chat-composer">
        <NativePlanChecklist steps={state?.plan ?? []} />
        <NativeStatusCard
          projectId={projectId}
          state={state}
          onBuild={() => void build()}
          building={building}
        />

        {error && <p className="text-xs text-destructive">{error}</p>}

        <Textarea
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void send();
            }
          }}
          placeholder="e.g. Add a wishlist screen, or say “build the APK”"
          className="min-h-20 resize-none"
          maxLength={4000}
          disabled={busy || building}
        />
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] text-muted-foreground">
            Only the changed files are rewritten. The APK is built only when you ask.
          </p>
          <Button
            size="sm"
            onClick={() => void send()}
            disabled={busy || building || active || !prompt.trim()}
          >
            {busy || building || active ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Send size={14} />
            )}
            <span className="ml-1.5">
              {active ? "Working…" : building ? "Building…" : "Send change"}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}
