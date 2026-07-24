DO $$
DECLARE
  v_anon text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsdGp3bXR3d25qcWxrdGtxaGl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTI1MTEsImV4cCI6MjA5Mjk4ODUxMX0.s9KAOSG3XI4CsmQXfitOQV4-QBmcEjEsmlMEX6xv16M';
  v_base text := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app';
  v_job record;
BEGIN
  FOR v_job IN
    SELECT jobid FROM cron.job
     WHERE command ILIKE '%/api/public/cron/social-graph-memory%'
        OR command ILIKE '%/api/public/cron/backup-db%'
        OR command ILIKE '%/api/public/cron/backup-storage%'
  LOOP
    PERFORM cron.unschedule(v_job.jobid);
  END LOOP;

  PERFORM cron.schedule(
    'medo-social-graph-memory-nightly',
    '30 23 * * *',
    format($q$ SELECT net.http_post(
      url := %L,
      headers := jsonb_build_object('Content-Type','application/json','apikey',%L),
      body := '{}'::jsonb
    ); $q$, v_base || '/api/public/cron/social-graph-memory', v_anon)
  );

  PERFORM cron.schedule(
    'medo-backup-db-weekly',
    '0 3 * * 0',
    format($q$ SELECT net.http_post(
      url := %L,
      headers := jsonb_build_object('Content-Type','application/json','apikey',%L),
      body := '{}'::jsonb
    ); $q$, v_base || '/api/public/cron/backup-db', v_anon)
  );

  PERFORM cron.schedule(
    'medo-backup-storage-weekly',
    '30 3 * * 0',
    format($q$ SELECT net.http_post(
      url := %L,
      headers := jsonb_build_object('Content-Type','application/json','apikey',%L),
      body := '{}'::jsonb
    ); $q$, v_base || '/api/public/cron/backup-storage', v_anon)
  );
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'cron rewire skipped: %', SQLERRM;
END $$;