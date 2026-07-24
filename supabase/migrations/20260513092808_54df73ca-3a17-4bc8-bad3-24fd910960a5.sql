-- Ensure required extensions
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Idempotent reschedule helpers: drop prior versions if they exist
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'backup-db-weekly') THEN
    PERFORM cron.unschedule('backup-db-weekly');
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'backup-storage-weekly') THEN
    PERFORM cron.unschedule('backup-storage-weekly');
  END IF;
END$$;

-- 1. Database NDJSON backup → R2 — Sunday 03:00 UTC
SELECT cron.schedule(
  'backup-db-weekly',
  '0 3 * * 0',
  $cron$
  SELECT net.http_post(
    url := 'https://elija.lovable.app/api/public/cron/backup-db',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-cron-secret', (SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 600000
  );
  $cron$
);

-- 2. Storage bucket mirror → R2 — Sunday 03:30 UTC (30 min after DB)
SELECT cron.schedule(
  'backup-storage-weekly',
  '30 3 * * 0',
  $cron$
  SELECT net.http_post(
    url := 'https://elija.lovable.app/api/public/cron/backup-storage',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-cron-secret', (SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 600000
  );
  $cron$
);