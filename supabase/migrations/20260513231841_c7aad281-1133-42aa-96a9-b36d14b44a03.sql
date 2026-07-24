
-- Step 0.5: switch every medo-* cron job from x-cron-secret to anon-key apikey header.
-- Root cause: agent_runtime_config.cron_secret was empty, so pg_cron sent header='',
-- handler env CRON_SECRET was set, every POST returned 401 → entire watchdog loop dead.
-- Fix: use the documented Supabase anon-key apikey pattern; the public route already
-- bypasses edge auth, no shared secret needed.

DO $$
DECLARE
  _host text := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app';
  _anon text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsdGp3bXR3d25qcWxrdGtxaGl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTI1MTEsImV4cCI6MjA5Mjk4ODUxMX0.s9KAOSG3XI4CsmQXfitOQV4-QBmcEjEsmlMEX6xv16M';
  _headers jsonb;
  _job record;
  _route text;
  _name text;
BEGIN
  _headers := jsonb_build_object('Content-Type','application/json','apikey',_anon);

  -- Defensively unschedule any legacy duplicates that are NOT on the canonical medo-* list.
  FOR _job IN
    SELECT jobname FROM cron.job
    WHERE (jobname LIKE 'agent-watchdog-%'
        OR jobname LIKE 'nightly-%'
        OR jobname LIKE 'reminders-cron%'
        OR jobname LIKE 'cron-watchdog-%')
  LOOP
    PERFORM cron.unschedule(_job.jobname);
  END LOOP;

  -- Reschedule the 17 canonical medo-* jobs using apikey header.
  -- Each call is idempotent: cron.schedule replaces an existing job of the same name.
  FOR _job IN
    SELECT * FROM (VALUES
      ('medo-watchdog-every-minute',         '* * * * *',     '/api/public/cron/watchdog'),
      ('medo-kid-ui-nudges-every-minute',    '* * * * *',     '/api/public/cron/kid-ui-nudges'),
      ('medo-linguistic-mirror-every-minute','* * * * *',     '/api/public/cron/linguistic-mirror'),
      ('medo-reminders-every-minute',        '* * * * *',     '/api/public/cron/reminders'),
      ('medo-escalate-unack-every-minute',   '* * * * *',     '/api/public/cron/escalate-unack'),
      ('medo-health-monitor-every-2min',     '*/2 * * * *',   '/api/public/cron/health-monitor'),
      ('medo-sensory-protection-every-3min', '*/3 * * * *',   '/api/public/cron/sensory-protection'),
      ('medo-executive-scaffold-every-5min', '*/5 * * * *',   '/api/public/cron/executive-scaffold'),
      ('medo-adaptive-replanning-every-10min','*/10 * * * *', '/api/public/cron/adaptive-replanning'),
      ('medo-drive-poll-every-15min',        '*/15 * * * *',  '/api/public/cron/drive-poll'),
      ('medo-day-rollover-hourly',           '15 * * * *',    '/api/public/cron/day-rollover'),
      ('medo-daily-data-harvest-hourly',     '0 6-22 * * *',  '/api/public/cron/daily-reminders'),
      ('medo-build-memory-nightly',          '30 2 * * *',    '/api/public/cron/build-memory'),
      ('medo-rolling-horizon-daily',         '0 4 * * *',     '/api/public/cron/rolling-horizon'),
      ('medo-proactive-prep-daily',          '15 5 * * *',    '/api/public/cron/proactive-prep'),
      ('medo-counterfactual-review-daily',   '15 23 * * *',   '/api/public/cron/counterfactual-review'),
      ('medo-backup-db-weekly',              '0 3 * * 0',     '/api/public/cron/backup-db'),
      ('medo-backup-storage-weekly',         '30 3 * * 0',    '/api/public/cron/backup-storage')
    ) AS t(jobname, schedule, route)
  LOOP
    _name := _job.jobname;
    _route := _job.route;
    PERFORM cron.schedule(
      _name,
      _job.schedule,
      format(
        $sql$SELECT net.http_post(url := %L, headers := %L::jsonb, body := '{}'::jsonb);$sql$,
        _host || _route,
        _headers::text
      )
    );
  END LOOP;
END $$;
