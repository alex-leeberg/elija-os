-- Ensure pg_cron + pg_net are available
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Replace any prior schedule
DO $$
BEGIN
  PERFORM cron.unschedule('drive-inbox-poll-10m');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'drive-inbox-poll-10m',
  '*/10 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://elija.life/api/public/cron/drive-poll',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1)
    ),
    body := jsonb_build_object('limitPerFamily', 10)
  );
  $$
);