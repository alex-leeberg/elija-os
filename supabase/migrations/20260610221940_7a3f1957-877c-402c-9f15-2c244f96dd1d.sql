DO $$
DECLARE
  v_secret text;
BEGIN
  SELECT cron_secret INTO v_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1;
  v_secret := COALESCE(v_secret, '');

  -- Executive scaffolding: every 30 min
  BEGIN PERFORM cron.unschedule('medo-executive-scaffold-every-15min'); EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN PERFORM cron.unschedule('medo-executive-scaffold-every-30min'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'medo-executive-scaffold-every-30min',
    '*/30 * * * *',
    format(
      $f$SELECT net.http_post(url:=%L, headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',%L), body:='{}'::jsonb);$f$,
      'https://elija.lovable.app/api/public/cron/executive-scaffold', v_secret));

  -- Sensory protection: every 30 min
  BEGIN PERFORM cron.unschedule('medo-sensory-protection-every-15min'); EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN PERFORM cron.unschedule('medo-sensory-protection-every-30min'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'medo-sensory-protection-every-30min',
    '*/30 * * * *',
    format(
      $f$SELECT net.http_post(url:=%L, headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',%L), body:='{}'::jsonb);$f$,
      'https://elija.lovable.app/api/public/cron/sensory-protection', v_secret));

  -- Brain-rules learner: weekly, Sundays 02:00 UTC
  BEGIN PERFORM cron.unschedule('brain-rules-learner-daily'); EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN PERFORM cron.unschedule('brain-rules-learner-weekly'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'brain-rules-learner-weekly',
    '0 2 * * 0',
    format(
      $f$SELECT net.http_post(url:=%L, headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',%L), body:='{}'::jsonb);$f$,
      'https://elija.lovable.app/api/public/cron/brain-rules-learner', v_secret));
END $$;

UPDATE public.agent_goals SET schedule_cron = '*/30 * * * *', updated_at = now()
  WHERE slug IN ('executive_scaffolding','sensory_protection');
UPDATE public.agent_goals SET schedule_cron = '0 2 * * 0', updated_at = now()
  WHERE slug = 'brain_rules_learner';