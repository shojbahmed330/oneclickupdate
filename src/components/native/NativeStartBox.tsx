import { useState } from "react";
import { Loader2, Smartphone, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { startNativeRun } from "@/lib/native/api";

/** First prompt for a brand-new native project. */
export function NativeStartBox({
  projectId,
  onStarted,
}: {
  projectId: string;
  onStarted: (runId: string) => void;
}) {
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    const clean = prompt.trim();
    if (!clean || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await startNativeRun({
        projectId,
        prompt: clean,
        onEvent: () => {},
      });
      if (!result.runId) throw new Error("The builder did not return a run id.");
      onStarted(result.runId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Smartphone size={15} className="text-primary" />
        Native Android app
      </div>
      <p className="text-[11px] text-muted-foreground">
        The first build creates the Flutter app and an installable APK. After that,
        each message changes only what you ask.
      </p>
      <Textarea
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        placeholder="A habit tracker with a today list, a detail screen and a new habit form…"
        className="min-h-24 resize-none"
        maxLength={4000}
        disabled={busy}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
      <Button
        onClick={() => void start()}
        disabled={busy || !prompt.trim()}
        className="h-10 w-full"
      >
        {busy ? (
          <Loader2 size={15} className="animate-spin" />
        ) : (
          <Sparkles size={15} />
        )}
        <span className="ml-1.5">{busy ? "Starting…" : "Build native APK"}</span>
      </Button>
    </div>
  );
}
