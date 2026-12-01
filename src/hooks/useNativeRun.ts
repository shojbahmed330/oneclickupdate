import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import {
  getNativeRunState,
  type NativeBuildRow,
  type NativePlanStep,
  type NativeRunRow,
  type NativeStepRow,
} from "@/lib/native/api";

export type NativeRunState = {
  run: NativeRunRow | null;
  build: NativeBuildRow | null;
  steps: NativeStepRow[];
  plan: NativePlanStep[];
};

const ACTIVE = ["spec", "generating", "building", "repairing"];

/** Latest native run for a project, polled while it is working. */
export function useNativeRun(projectId: string, initialRunId?: string | null) {
  const [runId, setRunId] = useState<string | null>(initialRunId ?? null);
  const [state, setState] = useState<NativeRunState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (initialRunId) setRunId(initialRunId);
  }, [initialRunId]);

  useEffect(() => {
    if (initialRunId || runId) return;
    let cancelled = false;
    supabase
      .from("native_runs")
      .select("id")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        if (data?.id) setRunId(data.id);
        else setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, initialRunId, runId]);

  const refresh = useCallback(async () => {
    if (!runId) return;
    const next = await getNativeRunState(runId);
    setState(next);
    setLoading(false);
  }, [runId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const status = state?.run?.status;
  useEffect(() => {
    if (!runId || !status) return;
    if (!ACTIVE.includes(status)) return;
    const timer = window.setInterval(() => {
      void refresh();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [runId, status, refresh]);

  return { runId, setRunId, state, loading, refresh };
}
