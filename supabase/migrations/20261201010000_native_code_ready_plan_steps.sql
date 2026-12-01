-- Build-on-demand gate + a persistent checklist for native runs.
-- A run that finished generating code stops at "code_ready"; the APK build is
-- started only by an explicit user action.

ALTER TYPE public.native_run_status ADD VALUE IF NOT EXISTS 'code_ready';

CREATE TABLE IF NOT EXISTS public.native_plan_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  run_id uuid REFERENCES public.native_runs(id) ON DELETE CASCADE,
  step_key text NOT NULL,
  label text NOT NULL,
  status text NOT NULL DEFAULT 'pending', -- pending | running | done | failed | skipped
  detail text,
  step_order integer NOT NULL DEFAULT 0,
  evidence jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_native_plan_steps_run
  ON public.native_plan_steps(run_id, step_order);

ALTER TABLE public.native_plan_steps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view own native plan steps" ON public.native_plan_steps;
CREATE POLICY "Users view own native plan steps"
  ON public.native_plan_steps FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.native_runs r
      WHERE r.id = run_id
        AND (r.user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
    )
  );
