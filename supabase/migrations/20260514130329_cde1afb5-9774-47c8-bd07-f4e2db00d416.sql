ALTER TABLE public.elija_devices
  ADD COLUMN IF NOT EXISTS last_snapshot_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_snapshot_slot text,
  ADD COLUMN IF NOT EXISTS last_snapshot_version integer;

CREATE INDEX IF NOT EXISTS idx_elija_devices_freshness
  ON public.elija_devices (family_id, last_snapshot_at)
  WHERE is_deleted = false;

INSERT INTO public.agent_goals (
  family_id, slug, title, description, brain_region, why_it_matters,
  category, severity_on_fail, max_retries, schedule_cron,
  expected_max_gap_seconds, owner_route, enabled
)
SELECT
  f.id,
  'offline_snapshot_freshness',
  'Offline Snapshot Freshness',
  'Watches that every kid device has a recent offline snapshot so the planner keeps working when Wi-Fi drops.',
  'Brainstem',
  'A stale snapshot means the iPad cannot show today''s plan during a network drop. We catch this before it bites.',
  'active','medium',1,'*/30 * * * *',2400,
  '/api/public/cron/offline-snapshot-freshness',
  true
FROM public.families f
WHERE f.is_deleted = false
  AND NOT EXISTS (
    SELECT 1 FROM public.agent_goals g
    WHERE g.family_id = f.id AND g.slug = 'offline_snapshot_freshness'
  );

DO $$
DECLARE
  v_anon text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsdGp3bXR3d25qcWxrdGtxaGl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTI1MTEsImV4cCI6MjA5Mjk4ODUxMX0.s9KAOSG3XI4CsmQXfitOQV4-QBmcEjEsmlMEX6xv16M';
  v_base text := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app';
BEGIN
  BEGIN PERFORM cron.unschedule('offline-snapshot-freshness-30m'); EXCEPTION WHEN OTHERS THEN NULL; END;

  PERFORM cron.schedule(
    'offline-snapshot-freshness-30m',
    '*/30 * * * *',
    format($q$ SELECT net.http_post(
      url := %L,
      headers := jsonb_build_object('Content-Type','application/json','apikey',%L),
      body := '{}'::jsonb
    ); $q$, v_base || '/api/public/cron/offline-snapshot-freshness', v_anon)
  );
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'cron registration skipped: %', SQLERRM;
END $$;