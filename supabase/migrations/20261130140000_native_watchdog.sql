-- Watchdog: native generation stuck in spec/generating for more than 15
-- minutes is marked failed so the UI does not wait forever.
-- pg_cron is available on Supabase; the schedule is idempotent.

CREATE EXTENSION IF NOT EXISTS pg_cron;

DO $$
BEGIN
  PERFORM cron.unschedule('native-stale-runs');
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

SELECT cron.schedule(
  'native-stale-runs',
  '*/10 * * * *',
  $cron$
  UPDATE public.native_runs
  SET status = 'failed',
      error = '[{"stage":"generating","message":"Stale run watchdog: generation did not finish"}]'::jsonb,
      finished_at = now()
  WHERE status IN ('spec', 'generating')
    AND updated_at < now() - interval '15 minutes';
  $cron$
);

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261130140000', '20261130140000_native_watchdog.sql')
ON CONFLICT (version) DO NOTHING;
