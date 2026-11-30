-- Native pipeline metrics: time to APK, model usage and artifact size.
-- Additive only; existing run rows keep working.

ALTER TABLE public.native_runs
  ADD COLUMN IF NOT EXISTS time_to_apk_seconds integer,
  ADD COLUMN IF NOT EXISTS tokens integer,
  ADD COLUMN IF NOT EXISTS cost_estimate numeric(12, 6),
  ADD COLUMN IF NOT EXISTS apk_size_bytes bigint;

COMMENT ON COLUMN public.native_runs.time_to_apk_seconds IS
  'Wall-clock seconds from run start to a ready APK.';
COMMENT ON COLUMN public.native_runs.cost_estimate IS
  'Estimated OpenRouter cost in USD for this run.';

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261130130000', '20261130130000_native_metrics.sql')
ON CONFLICT (version) DO NOTHING;
