-- Step cursor for the GitHub generation worker. Each worker call advances one
-- model step; a 5-screen app needs screens + router + QA + fix + final QA.

ALTER TABLE public.native_runs
  ADD COLUMN IF NOT EXISTS generation_step integer NOT NULL DEFAULT 0;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261130150000', '20261130150000_native_generation_step.sql')
ON CONFLICT (version) DO NOTHING;
