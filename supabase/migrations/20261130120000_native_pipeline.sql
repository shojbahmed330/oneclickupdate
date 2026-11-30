-- Native Flutter pipeline: app specs, runs, builds, steps, repairs, checkpoints.
-- The existing React/Capacitor pipeline is untouched.

-- Enums (idempotent for safe re-runs in the SQL editor)
DO $$ BEGIN
  CREATE TYPE public.native_run_status AS ENUM (
    'queued', 'spec', 'generating', 'building', 'repairing', 'ready', 'failed', 'cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.native_build_status AS ENUM (
    'queued', 'running', 'ready', 'failed', 'cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- One current spec per project.
CREATE TABLE IF NOT EXISTS public.app_specs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  spec jsonb NOT NULL,
  language text NOT NULL DEFAULT 'en',
  status text NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_specs_project_unique UNIQUE (project_id)
);

CREATE INDEX IF NOT EXISTS idx_app_specs_user ON public.app_specs(user_id, created_at DESC);

-- One run per prompt. A run owns its spec, build chain, repair events and checkpoints.
CREATE TABLE IF NOT EXISTS public.native_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  spec_id uuid REFERENCES public.app_specs(id) ON DELETE SET NULL,
  status public.native_run_status NOT NULL DEFAULT 'queued',
  stage text NOT NULL DEFAULT 'spec',
  attempt integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 10,
  prompt text NOT NULL,
  model text,
  error jsonb,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_native_runs_project ON public.native_runs(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_native_runs_user ON public.native_runs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_native_runs_status ON public.native_runs(status, created_at DESC);

-- One row per build attempt. The repair loop increments `attempt`.
CREATE TABLE IF NOT EXISTS public.native_builds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid REFERENCES public.native_runs(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  attempt integer NOT NULL DEFAULT 1,
  status public.native_build_status NOT NULL DEFAULT 'queued',
  target text NOT NULL DEFAULT 'apk-debug',
  apk_url text,
  aab_url text,
  log_url text,
  error jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_native_builds_run ON public.native_builds(run_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_native_builds_project ON public.native_builds(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_native_builds_user ON public.native_builds(user_id, created_at DESC);

-- Step-by-step build timeline shown in the native progress UI.
CREATE TABLE IF NOT EXISTS public.native_build_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  build_id uuid NOT NULL REFERENCES public.native_builds(id) ON DELETE CASCADE,
  step_key text NOT NULL,
  label text NOT NULL,
  status text NOT NULL DEFAULT 'pending', -- pending | running | done | failed | skipped
  detail text,
  step_order integer NOT NULL DEFAULT 0,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT native_build_steps_build_key_unique UNIQUE (build_id, step_key)
);

CREATE INDEX IF NOT EXISTS idx_native_build_steps_build ON public.native_build_steps(build_id, step_order);

-- Audit trail for the repair factory. Never delete; the admin dashboard uses this.
CREATE TABLE IF NOT EXISTS public.repair_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.native_runs(id) ON DELETE CASCADE,
  attempt integer NOT NULL,
  stage text NOT NULL,
  error jsonb,
  action text NOT NULL, -- retry | fallback | stop
  reason text NOT NULL DEFAULT '',
  model text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_repair_events_run ON public.repair_events(run_id, created_at DESC);

-- File snapshots before repair. Task 5 uses these for rollback.
CREATE TABLE IF NOT EXISTS public.native_checkpoints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.native_runs(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  attempt integer NOT NULL DEFAULT 0,
  files jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_native_checkpoints_run ON public.native_checkpoints(run_id, created_at DESC);

-- Updated-at triggers (reuse the existing function).
DROP TRIGGER IF EXISTS trg_app_specs_updated ON public.app_specs;
CREATE TRIGGER trg_app_specs_updated
  BEFORE UPDATE ON public.app_specs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_native_runs_updated ON public.native_runs;
CREATE TRIGGER trg_native_runs_updated
  BEFORE UPDATE ON public.native_runs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_native_builds_updated ON public.native_builds;
CREATE TRIGGER trg_native_builds_updated
  BEFORE UPDATE ON public.native_builds
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- RLS: users read their own rows; admins read all. Writes happen through
-- service-role Edge Functions only (no user INSERT/UPDATE/DELETE policies).
ALTER TABLE public.app_specs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.native_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.native_builds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.native_build_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repair_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.native_checkpoints ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view own app specs" ON public.app_specs;
CREATE POLICY "Users view own app specs"
  ON public.app_specs FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users view own native runs" ON public.native_runs;
CREATE POLICY "Users view own native runs"
  ON public.native_runs FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users view own native builds" ON public.native_builds;
CREATE POLICY "Users view own native builds"
  ON public.native_builds FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users view own native build steps" ON public.native_build_steps;
CREATE POLICY "Users view own native build steps"
  ON public.native_build_steps FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.native_builds b
      WHERE b.id = build_id
        AND (b.user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
    )
  );

DROP POLICY IF EXISTS "Users view own repair events" ON public.repair_events;
CREATE POLICY "Users view own repair events"
  ON public.repair_events FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.native_runs r
      WHERE r.id = run_id
        AND (r.user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
    )
  );

DROP POLICY IF EXISTS "Users view own native checkpoints" ON public.native_checkpoints;
CREATE POLICY "Users view own native checkpoints"
  ON public.native_checkpoints FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- Realtime for the progress UI (idempotent publication adds).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'native_runs'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.native_runs;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'native_builds'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.native_builds;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'native_build_steps'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.native_build_steps;
  END IF;
END $$;

ALTER TABLE public.native_runs REPLICA IDENTITY FULL;
ALTER TABLE public.native_builds REPLICA IDENTITY FULL;
ALTER TABLE public.native_build_steps REPLICA IDENTITY FULL;

-- Mark this migration as applied so `supabase db push` does not re-run it.
INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261130120000', '20261130120000_native_pipeline.sql')
ON CONFLICT (version) DO NOTHING;
