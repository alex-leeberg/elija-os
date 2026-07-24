-- =============================================================================
-- AUDIT REMEDIATION — Brain & Memory Overhaul (Items 2, 3, 4, 5)
-- =============================================================================

-- 1. Ensure required extensions exist (idempotent).
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 2. Dedup: unschedule every existing cron job whose name relates to our 5 targets.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT jobname
      FROM cron.job
     WHERE jobname IS NOT NULL
       AND jobname ~* '(remind|escalat|stale[-_]metric|missed[-_]pulse)'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;
END$$;

-- 3. Re-schedule the canonical 5 jobs pointing at the stable PRODUCTION URL.
--    Single source of truth — anyone re-running this migration gets exactly
--    one entry per job, no duplicates.

SELECT cron.schedule(
  'reminders',
  '* * * * *',
  $$SELECT net.http_post(
      url := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app/api/public/cron/reminders',
      headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsdGp3bXR3d25qcWxrdGtxaGl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTI1MTEsImV4cCI6MjA5Mjk4ODUxMX0.s9KAOSG3XI4CsmQXfitOQV4-QBmcEjEsmlMEX6xv16M"}'::jsonb,
      body := '{}'::jsonb
  );$$
);

SELECT cron.schedule(
  'daily-reminders',
  '0 6-22 * * *',
  $$SELECT net.http_post(
      url := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app/api/public/cron/daily-reminders',
      headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsdGp3bXR3d25qcWxrdGtxaGl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTI1MTEsImV4cCI6MjA5Mjk4ODUxMX0.s9KAOSG3XI4CsmQXfitOQV4-QBmcEjEsmlMEX6xv16M"}'::jsonb,
      body := '{}'::jsonb
  );$$
);

SELECT cron.schedule(
  'escalate-unack',
  '* * * * *',
  $$SELECT net.http_post(
      url := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app/api/public/cron/escalate-unack',
      headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsdGp3bXR3d25qcWxrdGtxaGl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTI1MTEsImV4cCI6MjA5Mjk4ODUxMX0.s9KAOSG3XI4CsmQXfitOQV4-QBmcEjEsmlMEX6xv16M"}'::jsonb,
      body := '{}'::jsonb
  );$$
);

SELECT cron.schedule(
  'stale-metric-nudges',
  '5 * * * *',
  $$SELECT net.http_post(
      url := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app/api/public/cron/stale-metric-nudges',
      headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsdGp3bXR3d25qcWxrdGtxaGl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTI1MTEsImV4cCI6MjA5Mjk4ODUxMX0.s9KAOSG3XI4CsmQXfitOQV4-QBmcEjEsmlMEX6xv16M"}'::jsonb,
      body := '{}'::jsonb
  );$$
);

SELECT cron.schedule(
  'missed-pulse-escalation',
  '*/15 21-23 * * *',
  $$SELECT net.http_post(
      url := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app/api/public/cron/missed-pulse-escalation',
      headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsdGp3bXR3d25qcWxrdGtxaGl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTI1MTEsImV4cCI6MjA5Mjk4ODUxMX0.s9KAOSG3XI4CsmQXfitOQV4-QBmcEjEsmlMEX6xv16M"}'::jsonb,
      body := '{}'::jsonb
  );$$
);

-- 4. Backfill agent_goals.owner_route for the two new goals (so the watchdog
--    and self-healing RCA loop can map heartbeats back to these endpoints).
UPDATE public.agent_goals
   SET owner_route = '/api/public/cron/stale-metric-nudges'
 WHERE slug = 'stale_metric_nudges'
   AND (owner_route IS NULL OR owner_route = '');

UPDATE public.agent_goals
   SET owner_route = '/api/public/cron/missed-pulse-escalation'
 WHERE slug = 'missed_pulse_escalation'
   AND (owner_route IS NULL OR owner_route = '');

-- 5. Seed additional metric cadences. weight=3d already seeded by the
--    Pillar-3 migration; add height + head_circumference at 30d.
INSERT INTO public.tracked_metric_cadence (metric_key, cadence_days, enabled)
VALUES
  ('height', 30, true),
  ('head_circumference', 30, true)
ON CONFLICT (metric_key) DO NOTHING;
