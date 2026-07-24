-- ============================================================================
-- Cron Registration Hardening (post Phase 11.1 audit)
-- ----------------------------------------------------------------------------
-- The audit found that `offline-snapshot-freshness-30m` was created in
-- agent_goals but never actually fired (total_runs=0 for 22h). Root cause:
-- the registration block was wrapped in EXCEPTION WHEN OTHERS THEN RAISE
-- NOTICE, which silently swallowed any pg_cron error. We re-register all
-- crons that have shown the symptom (or share that fragile pattern) WITHOUT
-- the swallowing block, and add a strict assertion that fails loudly if the
-- jobs are not in cron.job afterwards.
-- ============================================================================

DO $hardening$
DECLARE
  v_anon text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsdGp3bXR3d25qcWxrdGtxaGl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTI1MTEsImV4cCI6MjA5Mjk4ODUxMX0.s9KAOSG3XI4CsmQXfitOQV4-QBmcEjEsmlMEX6xv16M';
  v_base text := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app';
  v_missing text;
BEGIN
  -- Drop existing schedules (if any) so re-registration is deterministic.
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'offline-snapshot-freshness-30m') THEN
    PERFORM cron.unschedule('offline-snapshot-freshness-30m');
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'brain-rules-learner-daily') THEN
    PERFORM cron.unschedule('brain-rules-learner-daily');
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'backup-db-weekly') THEN
    PERFORM cron.unschedule('backup-db-weekly');
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'backup-storage-weekly') THEN
    PERFORM cron.unschedule('backup-storage-weekly');
  END IF;

  -- Re-register, NO EXCEPTION block — if any cron.schedule fails, the whole
  -- migration must fail.
  PERFORM cron.schedule(
    'offline-snapshot-freshness-30m',
    '*/30 * * * *',
    format($q$ SELECT net.http_post(
      url := %L,
      headers := jsonb_build_object('Content-Type','application/json','apikey',%L),
      body := '{}'::jsonb
    ); $q$, v_base || '/api/public/cron/offline-snapshot-freshness', v_anon)
  );

  PERFORM cron.schedule(
    'brain-rules-learner-daily',
    '45 23 * * *',
    format($q$ SELECT net.http_post(
      url := %L,
      headers := jsonb_build_object('Content-Type','application/json','apikey',%L),
      body := '{}'::jsonb
    ); $q$, v_base || '/api/public/cron/brain-rules-learner', v_anon)
  );

  PERFORM cron.schedule(
    'backup-db-weekly',
    '0 3 * * 0',
    format($q$ SELECT net.http_post(
      url := %L,
      headers := jsonb_build_object('Content-Type','application/json','apikey',%L),
      body := '{}'::jsonb
    ); $q$, v_base || '/api/public/cron/backup-db', v_anon)
  );

  PERFORM cron.schedule(
    'backup-storage-weekly',
    '30 3 * * 0',
    format($q$ SELECT net.http_post(
      url := %L,
      headers := jsonb_build_object('Content-Type','application/json','apikey',%L),
      body := '{}'::jsonb
    ); $q$, v_base || '/api/public/cron/backup-storage', v_anon)
  );

  -- Strict post-registration assertion. If any of the four jobs is missing
  -- from cron.job, abort the migration with a loud error so the PO sees it
  -- immediately instead of discovering it 24h later via the watchdog.
  SELECT string_agg(jobname, ', ')
    INTO v_missing
  FROM (VALUES
    ('offline-snapshot-freshness-30m'),
    ('brain-rules-learner-daily'),
    ('backup-db-weekly'),
    ('backup-storage-weekly')
  ) AS expected(jobname)
  WHERE NOT EXISTS (
    SELECT 1 FROM cron.job j WHERE j.jobname = expected.jobname
  );

  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Cron registration verification failed — missing jobs in cron.job: %', v_missing;
  END IF;
END
$hardening$;

-- ============================================================================
-- Phase 11 Grace-Period Backfill
-- ----------------------------------------------------------------------------
-- Existing active kid devices have NULL last_snapshot_at (they predate the
-- heartbeat). Stamp them as fresh now so the freshness watchdog gives them
-- a 24h window to phone home naturally instead of paging immediately.
-- We deliberately do NOT touch last_snapshot_slot/version — those stay NULL
-- until the first real heartbeat, so admins can still tell "real heartbeat"
-- from "grace stamp" by looking at the slot column.
-- ============================================================================

UPDATE public.elija_devices
   SET last_snapshot_at = now()
 WHERE is_deleted = false
   AND is_active = true
   AND last_snapshot_at IS NULL;