-- Tighten security on the new super-admin helper
REVOKE EXECUTE ON FUNCTION public.is_family_super_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_family_super_admin(uuid) TO authenticated;

-- Re-register pg_cron jobs at lower cadence. cron.schedule replaces by name.
DO $$
BEGIN
  PERFORM cron.unschedule('medo-linguistic-mirror-every-minute');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
DECLARE
  v_url text := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app';
  v_headers jsonb := '{"Content-Type":"application/json","apikey":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsdGp3bXR3d25qcWxrdGtxaGl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTI1MTEsImV4cCI6MjA5Mjk4ODUxMX0.s9KAOSG3XI4CsmQXfitOQV4-QBmcEjEsmlMEX6xv16M"}'::jsonb;
BEGIN
  PERFORM cron.schedule('medo-kid-ui-nudges-every-15min','*/15 * * * *',
    format($f$select net.http_post(url:=%L, headers:=%L::jsonb, body:='{}'::jsonb)$f$, v_url||'/api/public/cron/kid-ui-nudges', v_headers));
  PERFORM cron.schedule('medo-executive-scaffold-every-15min','*/15 * * * *',
    format($f$select net.http_post(url:=%L, headers:=%L::jsonb, body:='{}'::jsonb)$f$, v_url||'/api/public/cron/executive-scaffold', v_headers));
  PERFORM cron.schedule('medo-sensory-protection-every-15min','*/15 * * * *',
    format($f$select net.http_post(url:=%L, headers:=%L::jsonb, body:='{}'::jsonb)$f$, v_url||'/api/public/cron/sensory-protection', v_headers));
  PERFORM cron.schedule('medo-adaptive-replanning-hourly','0 * * * *',
    format($f$select net.http_post(url:=%L, headers:=%L::jsonb, body:='{}'::jsonb)$f$, v_url||'/api/public/cron/adaptive-replanning', v_headers));
  PERFORM cron.schedule('medo-agent-rca-every-15min','*/15 * * * *',
    format($f$select net.http_post(url:=%L, headers:=%L::jsonb, body:='{}'::jsonb)$f$, v_url||'/api/public/cron/agent-rca', v_headers));
  PERFORM cron.schedule('medo-counterfactual-review-weekly','15 23 * * 0',
    format($f$select net.http_post(url:=%L, headers:=%L::jsonb, body:='{}'::jsonb)$f$, v_url||'/api/public/cron/counterfactual-review', v_headers));
  PERFORM cron.schedule('medo-social-graph-memory-weekly','30 23 * * 0',
    format($f$select net.http_post(url:=%L, headers:=%L::jsonb, body:='{}'::jsonb)$f$, v_url||'/api/public/cron/social-graph-memory', v_headers));

  -- Best-effort unschedule old names
  PERFORM cron.unschedule('medo-kid-ui-nudges-every-minute');
  PERFORM cron.unschedule('medo-executive-scaffold-every-5min');
  PERFORM cron.unschedule('medo-sensory-protection-every-3min');
  PERFORM cron.unschedule('medo-adaptive-replanning-every-10min');
  PERFORM cron.unschedule('medo-counterfactual-review-daily');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;
