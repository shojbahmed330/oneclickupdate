import {
  CheckCircle2,
  Circle,
  Loader2,
  MinusCircle,
  XCircle,
} from "lucide-react";

import type { NativePlanStep } from "@/lib/native/api";

function StepIcon({ status }: { status: string }) {
  if (status === "done") {
    return <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-500" />;
  }
  if (status === "running") {
    return <Loader2 size={13} className="mt-0.5 shrink-0 animate-spin text-primary" />;
  }
  if (status === "failed") {
    return <XCircle size={13} className="mt-0.5 shrink-0 text-destructive" />;
  }
  if (status === "skipped") {
    return <MinusCircle size={13} className="mt-0.5 shrink-0 text-muted-foreground" />;
  }
  return <Circle size={13} className="mt-0.5 shrink-0 text-muted-foreground/50" />;
}

export function NativePlanChecklist({ steps }: { steps: NativePlanStep[] }) {
  if (steps.length === 0) return null;
  const done = steps.filter((step) => step.status === "done").length;

  return (
    <div className="rounded-xl border border-border/60 bg-card p-3 text-xs">
      <div className="mb-2 flex items-center justify-between">
        <p className="font-medium">Plan</p>
        <span className="text-[10px] text-muted-foreground">
          {done}/{steps.length} done
        </span>
      </div>
      <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
        {steps.map((step) => (
          <div key={step.id} className="flex items-start gap-2">
            <StepIcon status={step.status} />
            <div className="min-w-0">
              <p
                className={`leading-snug ${
                  step.status === "pending" ? "text-muted-foreground" : ""
                }`}
              >
                {step.label}
              </p>
              {step.detail && (
                <p className="line-clamp-2 text-[10px] text-muted-foreground">
                  {step.detail}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
