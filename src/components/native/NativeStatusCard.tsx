import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Download, Loader2 } from "lucide-react";

import type { NativeRunState } from "@/hooks/useNativeRun";

const PHASE: Record<string, string> = {
  spec: "Reading the spec…",
  generating: "Writing the Flutter app…",
  building: "Building the APK…",
  repairing: "Fixing the build and rebuilding…",
  ready: "APK ready",
  failed: "Build failed",
};

export function NativeStatusCard({
  projectId,
  state,
}: {
  projectId: string;
  state: NativeRunState | null;
}) {
  const run = state?.run;
  if (!run) return null;

  const active = ["spec", "generating", "building", "repairing"].includes(run.status);
  const apkUrl = state?.build?.status === "ready" ? state.build.apk_url : null;
  const current = state?.steps.find((step) => step.status === "running");
  const lastDone = [...(state?.steps ?? [])].reverse().find((step) => step.status === "done");
  const failedStep = state?.steps.find((step) => step.status === "failed");
  // The queued row stays "running" while GitHub picks the job up; once the
  // build is ready, show no step instead of a stale "Queued" line.
  const step = run.status === "ready"
    ? null
    : run.status === "failed"
      ? failedStep ?? lastDone
      : current ?? lastDone;
  const error = run.error?.[0]?.message;

  return (
    <div className="rounded-xl border border-border/60 bg-muted/30 p-3 text-xs space-y-2">
      <div className="flex items-center gap-2">
        {run.status === "ready" ? (
          <CheckCircle2 size={15} className="text-emerald-500" />
        ) : run.status === "failed" ? (
          <AlertTriangle size={15} className="text-destructive" />
        ) : (
          <Loader2 size={15} className="animate-spin text-primary" />
        )}
        <span className="font-medium">{PHASE[run.status] ?? run.status}</span>
        {run.stage && active && (
          <span className="text-[10px] text-muted-foreground">{run.stage}</span>
        )}
      </div>

      {step && (
        <p className="text-muted-foreground">
          {step.label}
          {step.detail ? ` — ${step.detail}` : ""}
        </p>
      )}

      {run.status === "repairing" && (
        <p className="text-amber-500">
          Build failed — the repair agent is fixing it and will rebuild.
        </p>
      )}

      {run.status === "failed" && error && (
        <p className="text-destructive line-clamp-3">{error}</p>
      )}

      {apkUrl && (
        <a
          href={apkUrl}
          download
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-medium text-white hover:bg-emerald-500"
        >
          <Download size={13} /> Download APK
        </a>
      )}

      <Link
        to={`/native?project=${projectId}`}
        className="block text-[10px] font-medium text-primary hover:underline"
      >
        Full build details →
      </Link>
    </div>
  );
}
