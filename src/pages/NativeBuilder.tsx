import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Download, Loader2, Rocket, Smartphone, Sparkles } from "lucide-react";

import { useAuth } from "@/hooks/useAuth";
import { createProject } from "@/lib/store";
import { BackendStatusButton } from "@/components/builder/BackendStatusButton";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  getNativeRunState,
  startNativeRun,
  triggerNativeBuild,
  type NativeEvent,
  type NativeStepRow,
} from "@/lib/native/api";

type Phase = "idle" | "spec" | "generating" | "review" | "building" | "ready" | "failed";

type SpecSummary = {
  appName?: string;
  packageId?: string;
  language?: string;
  auth?: string;
  screens?: unknown[];
};

const EXAMPLES = [
  "A habit tracker with streaks, a detail screen and a new habit form",
  "An expense tracker with categories, monthly totals and a stats screen",
  "A Bangla vocabulary trainer with flashcards and a quiz",
];

function nameFromPrompt(prompt: string): string {
  const words = prompt.trim().split(/\s+/).slice(0, 4).join(" ");
  return (words || "Native App").slice(0, 40);
}

const PHASE_LABEL: Record<Phase, string> = {
  idle: "Describe the app you want",
  spec: "Reading your idea…",
  generating: "Writing the Flutter app…",
  review: "Code is ready — build the APK when you're satisfied",
  building: "Building the APK (with automatic repair)…",
  ready: "Your APK is ready",
  failed: "The build could not finish",
};

const NativeBuilder = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const projectParam = searchParams.get("project");

  const [prompt, setPrompt] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [runId, setRunId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(projectParam);
  const [spec, setSpec] = useState<SpecSummary | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [steps, setSteps] = useState<NativeStepRow[]>([]);
  const [apkUrl, setApkUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!loading && !user) navigate("/auth");
  }, [loading, user, navigate]);

  useEffect(() => {
    if ((phase !== "building" && phase !== "generating") || !runId) return;
    let cancelled = false;
    let timer: number | undefined;

    const tick = async () => {
      try {
        const state = await getNativeRunState(runId);
        if (cancelled) return;
        setSteps(state.steps);
        setRepairing(state.run?.status === "repairing");

        if (state.run?.status === "ready" && state.build?.apk_url) {
          setApkUrl(state.build.apk_url);
          setPhase("ready");
          return;
        }
        if (state.run?.status === "code_ready") {
          setPhase((current) => (current === "building" ? current : "review"));
          return;
        }
        if (state.run?.status === "failed") {
          setError(state.run.error?.[0]?.message ?? "The build failed.");
          setPhase("failed");
          return;
        }
        if (
          state.run &&
          ["spec", "generating"].includes(state.run.status) &&
          state.run.created_at
        ) {
          const started = Date.parse(state.run.created_at);
          if (Number.isFinite(started) && Date.now() - started > 50 * 60_000) {
            setError("Generation timed out. Please try again.");
            setPhase("failed");
            return;
          }
        }
        if (
          state.run?.status === "building" ||
          state.run?.status === "repairing"
        ) {
          setPhase((current) => (current === "generating" ? "building" : current));
        }
      } catch {
        // Transient polling errors are retried on the next tick.
      }
      timer = window.setTimeout(tick, 3000);
    };

    void tick();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [phase, runId]);

  const start = async () => {
    const clean = prompt.trim();
    if (!clean || busy) return;

    setBusy(true);
    setPhase("spec");
    setSpec(null);
    setLogs([]);
    setSteps([]);
    setApkUrl(null);
    setError(null);
    setRepairing(false);
    let failed = false;

    try {
      const project = projectParam
        ? { id: projectParam }
        : await createProject(nameFromPrompt(clean), clean.slice(0, 200));
      setProjectId(project.id);
      const controller = new AbortController();
      abortRef.current = controller;

      const handleEvent = (event: NativeEvent) => {
        if (event.type === "spec") {
          setSpec(event.spec as SpecSummary);
          setPhase("generating");
        } else if (event.type === "tool-input") {
          setLogs((prev) => [...prev.slice(-39), `→ ${String(event.toolName)}`]);
        } else if (event.type === "tool-output") {
          const output = event.output as { error?: string } | undefined;
          if (output?.error) {
            setLogs((prev) => [...prev.slice(-39), `  ✗ ${output.error}`]);
          }
        } else if (event.type === "files-saved") {
          setLogs((prev) => [...prev.slice(-39), `  saved ${String(event.files)} files`]);
        } else if (event.type === "error") {
          failed = true;
          setError(String(event.message ?? "The agent failed."));
          setPhase("failed");
        }
      };

      const { runId: startedRunId, spec: startedSpec, background } =
        await startNativeRun({
          projectId: project.id,
          prompt: clean,
          signal: controller.signal,
          onEvent: handleEvent,
        });

      if (failed) return;
      if (!startedRunId) throw new Error("The agent did not return a run id.");

      if (startedSpec) setSpec(startedSpec as SpecSummary);
      setRunId(startedRunId);
      setPhase(background ? "generating" : "review");
    } catch (caught) {
      if ((caught as Error).name === "AbortError") return;
      setError(caught instanceof Error ? caught.message : String(caught));
      setPhase("failed");
    } finally {
      setBusy(false);
    }
  };

  const buildNow = async () => {
    if (!projectId || !runId) return;
    setPhase("building");
    setError(null);
    try {
      await triggerNativeBuild(projectId, runId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      setPhase("review");
    }
  };

  const reset = () => {
    abortRef.current?.abort();
    setPhase("idle");
    setPrompt("");
    setRunId(null);
    setProjectId(null);
    setSpec(null);
    setLogs([]);
    setSteps([]);
    setApkUrl(null);
    setError(null);
    setRepairing(false);
    if (projectParam) navigate("/native");
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] grid place-items-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border/60 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Link
            to="/projects"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border/60 text-muted-foreground hover:text-foreground"
            aria-label="Back to projects"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-primary" />
            <div>
              <p className="text-sm font-semibold leading-tight">Native app builder</p>
              <p className="text-[11px] text-muted-foreground">
                One prompt → Flutter app → installable APK
              </p>
            </div>
          </div>
          {projectId && (
            <div className="ml-auto">
              <BackendStatusButton projectId={projectId} native />
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-6 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="space-y-4">
          <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-sm">
            <h1 className="text-xl font-semibold">What should your app do?</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Describe it in English or Bangla. The builder writes the Flutter code,
              compiles an APK and repairs build errors automatically.
            </p>
            {projectParam && (
              <p className="mt-2 text-xs font-medium text-primary">
                Continuing an existing native project.
              </p>
            )}
            <Textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="A habit tracker with a today list, habit detail and a new habit form…"
              className="mt-4 min-h-32 resize-none"
              maxLength={4000}
              disabled={busy}
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => setPrompt(example)}
                  disabled={busy}
                  className="rounded-full border border-border/60 px-3 py-1.5 text-left text-[11px] text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
                >
                  {example}
                </button>
              ))}
            </div>
            <Button
              onClick={start}
              disabled={busy || !prompt.trim()}
              className="mt-4 h-11 w-full bg-gradient-primary text-primary-foreground shadow-glow"
            >
              {busy ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Working…
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-4 w-4" />
                  Build native APK
                </>
              )}
            </Button>
          </div>

          {spec && (
            <div className="rounded-2xl border border-border/60 bg-card p-5 text-sm">
              <p className="font-medium">{spec.appName}</p>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                {spec.packageId}
              </p>
              <p className="mt-2 text-muted-foreground">
                {Array.isArray(spec.screens) ? spec.screens.length : 0} screens ·{" "}
                {spec.language} · {spec.auth === "none" ? "local data" : spec.auth}
              </p>
            </div>
          )}

          {logs.length > 0 && (
            <div className="rounded-2xl border border-border/60 bg-card p-4">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Agent activity</p>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-muted-foreground">
                {logs.join("\n")}
              </pre>
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div className="rounded-2xl border border-border/60 bg-card p-5">
            <div className="flex items-center gap-2">
              {phase === "ready" ? (
                <Download className="h-4 w-4 text-emerald-500" />
              ) : phase === "review" ? (
                <Rocket className="h-4 w-4 text-primary" />
              ) : (
                <Loader2
                  className={`h-4 w-4 ${phase === "failed" || phase === "idle" ? "text-muted-foreground" : "animate-spin text-primary"}`}
                />
              )}
              <p className="text-sm font-medium">{PHASE_LABEL[phase]}</p>
            </div>
            {repairing && (
              <p className="mt-2 text-xs text-amber-500">
                Build failed — the repair agent is fixing it and will rebuild.
              </p>
            )}
            {error && <p className="mt-3 text-xs text-destructive">{error}</p>}
            {phase === "review" && (
              <Button className="mt-4 h-11 w-full" onClick={() => void buildNow()}>
                <Rocket className="mr-2 h-4 w-4" />
                Build APK
              </Button>
            )}
            {apkUrl && (
              <a href={apkUrl} download target="_blank" rel="noreferrer">
                <Button className="mt-4 h-11 w-full bg-emerald-600 text-white hover:bg-emerald-500">
                  <Download className="mr-2 h-4 w-4" />
                  Download APK
                </Button>
              </a>
            )}
            {(phase === "ready" || phase === "failed") && (
              <Button variant="outline" className="mt-2 h-10 w-full" onClick={reset}>
                Start another app
              </Button>
            )}
          </div>

          {steps.length > 0 && (
            <div className="rounded-2xl border border-border/60 bg-card p-5">
              <p className="mb-3 text-xs font-medium text-muted-foreground">Build steps</p>
              <ul className="space-y-2">
                {steps.map((step) => (
                  <li key={step.id} className="flex items-start gap-2 text-xs">
                    <span
                      className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                        step.status === "done"
                          ? "bg-emerald-500"
                          : step.status === "failed"
                            ? "bg-destructive"
                            : step.status === "running"
                              ? "animate-pulse bg-primary"
                              : "bg-muted-foreground/40"
                      }`}
                    />
                    <span className={step.status === "pending" ? "text-muted-foreground" : ""}>
                      {step.label}
                      {step.detail ? ` — ${step.detail}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

export default NativeBuilder;
