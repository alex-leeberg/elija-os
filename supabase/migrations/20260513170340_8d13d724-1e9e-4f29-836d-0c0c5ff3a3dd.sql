-- Step 0 cleanup ------------------------------------------------------
UPDATE public.agent_goals
SET enabled = false, is_deleted = true, updated_at = now()
WHERE slug IN ('health_monitoring_active', 'kid_ui_nudges_dispatch', 'escalation_dispatch');

UPDATE public.agent_goal_alerts
SET closed_at = now(),
    metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('closed_by', 'phase4_cleanup')
WHERE goal_id IN (SELECT id FROM public.agent_goals WHERE slug IN ('health_monitoring_active', 'kid_ui_nudges_dispatch', 'escalation_dispatch'))
  AND closed_at IS NULL;

-- Phase 4 promotions --------------------------------------------------
UPDATE public.agent_goals
SET category = 'active', enabled = true, severity_on_fail = 'medium', max_retries = 1,
    schedule_cron = '*/5 * * * *', expected_max_gap_seconds = 900,
    owner_route = '/api/public/cron/executive-scaffold', updated_at = now()
WHERE slug = 'executive_scaffolding';

UPDATE public.agent_goals
SET category = 'active', enabled = true, severity_on_fail = 'medium', max_retries = 1,
    schedule_cron = '*/3 * * * *', expected_max_gap_seconds = 600,
    owner_route = '/api/public/cron/sensory-protection', updated_at = now()
WHERE slug = 'sensory_protection';

UPDATE public.agent_goals
SET category = 'active', enabled = true, severity_on_fail = 'low', max_retries = 2,
    schedule_cron = '* * * * *', expected_max_gap_seconds = 300,
    owner_route = '/api/public/cron/linguistic-mirror', updated_at = now()
WHERE slug = 'linguistic_mirror';

-- Update seed trigger so future families get the new active set ------
CREATE OR REPLACE FUNCTION public.tg_seed_agent_goals_for_family()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $fn$
BEGIN
  INSERT INTO public.agent_goals
    (family_id, slug, title, description, brain_region, why_it_matters,
     category, severity_on_fail, max_retries, schedule_cron,
     expected_max_gap_seconds, owner_route, enabled)
  SELECT NEW.id, g.slug, g.title, g.description, g.brain_region, g.why_it_matters,
         g.category, g.severity_on_fail, g.max_retries, g.schedule_cron,
         g.expected_max_gap_seconds, g.owner_route, g.enabled
  FROM (VALUES
    ('daily_data_harvesting','Daily Data Harvesting','Ensure admins log mood, sleep, and notes daily.','Working Memory','Without a daily baseline, Medo is blind to drift.','active','medium',2,'0 6-22 * * *',7200,'/api/public/cron/daily-reminders',true),
    ('proactive_planning_horizon','Proactive Planning — Rolling Horizon','Keep the rolling 3-day horizon gap-filled and optimized.','Frontal Lobe','Removes daily decision fatigue.','active','medium',2,'0 4 * * *',172800,'/api/public/cron/rolling-horizon',true),
    ('proactive_planning_prep','Proactive Planning — Multi-day Prep','Detect upcoming events and prep them.','Frontal Lobe','Surfaces risk windows early.','active','medium',2,'15 5 * * *',172800,'/api/public/cron/proactive-prep',true),
    ('custom_reminders','Custom Reminders Dispatch','Execute parent-set alarms.','Frontal Lobe','Trust that scheduled fires.','active','medium',1,'* * * * *',300,'/api/public/cron/reminders',true),
    ('backup_db','System Resilience — DB Backup','Weekly NDJSON backup.','System','Disaster recovery insurance.','active','medium',2,'0 3 * * 0',691200,'/api/public/cron/backup-db',true),
    ('backup_storage','System Resilience — Storage Mirror','Weekly storage mirror.','System','Disaster recovery insurance for files.','active','medium',2,'30 3 * * 0',691200,'/api/public/cron/backup-storage',true),
    ('memory_consolidation','Nightly Memory Consolidation','Embed yesterday''s data.','Working Memory','Without consolidation the AI forgets overnight.','active','medium',2,'30 2 * * *',172800,'/api/public/cron/build-memory',true),
    ('day_rollover','Day Rollover Sweep','Sweep stale planner items at day boundary.','Frontal Lobe','Keeps history clean.','active','low',2,'15 * * * *',7200,'/api/public/cron/day-rollover',true),
    ('drive_inbox_ocr','Google Drive Inbox OCR','Poll Drive + OCR new docs.','Working Memory','Effortless paper capture.','active','low',2,'*/15 * * * *',3600,'/api/public/cron/drive-poll',true),
    ('health_monitoring','Live Health Monitoring','Watch Apple HR/SpO2.','Thalamus','Catch dysregulation early.','active','critical',0,'*/2 * * * *',600,'/api/public/cron/health-monitor',true),
    ('real_world_escalation','Real-World Escalation SMS','SMS Super-Admin on unack''d crit alerts.','System','Bridge digital→physical.','active','critical',0,'* * * * *',180,'/api/public/cron/escalate-unack',true),
    ('direct_kid_ui','Direct Kid-UI Interaction','Push due nudges to Kid UI realtime.','Frontal Lobe','Co-regulation in the moment.','active','medium',1,'* * * * *',300,'/api/public/cron/kid-ui-nudges',true),
    ('executive_scaffolding','Executive Scaffolding','Auto-break complex tasks before they overwhelm.','Frontal Lobe','Compensates for working-memory load.','active','medium',1,'*/5 * * * *',900,'/api/public/cron/executive-scaffold',true),
    ('sensory_protection','Sensory / Contextual Protection','Predict overload from biometrics + location.','Thalamus','Prevent meltdowns before they start.','active','medium',1,'*/3 * * * *',600,'/api/public/cron/sensory-protection',true),
    ('linguistic_mirror','Linguistic Mirror','Mirror calmer phrasing back to the kid.','Frontal Lobe','Reduces expressive load during stress.','active','low',2,'* * * * *',300,'/api/public/cron/linguistic-mirror',true),
    ('watchdog','Watchdog (meta)','Detects missed schedules and failures.','System','100% observability.','meta','critical',0,'* * * * *',180,'/api/public/cron/watchdog',true),
    ('watchdog_canary_sql','Watchdog Canary (SQL)','Independent SQL heartbeat.','System','Two execution paths.','meta','critical',0,'* * * * *',180,NULL,true),
    ('adaptive_replanning','Adaptive Re-planning','Adjust plan from signals.','Frontal Lobe','React to reality.','roadmap','low',0,NULL,NULL,NULL,false),
    ('memory_fetching','Context-Aware Memory Fetching','Surface past context.','Working Memory','Just-in-time recall.','roadmap','low',0,NULL,NULL,NULL,false),
    ('special_interest_infusion','Special Interest Infusion','Inject special interests.','Frontal Lobe','Wall→doorway.','roadmap','low',0,NULL,NULL,NULL,false),
    ('sleep_circadian_guardian','Sleep & Circadian Guardian','Cross-ref sleep + mood.','Hypothalamus','Catch drift early.','roadmap','low',0,NULL,NULL,NULL,false),
    ('social_graph_memory','Social Graph Memory','Per-person dossier.','Working Memory','Support the supporters.','roadmap','low',0,NULL,NULL,NULL,false),
    ('counterfactual_review','Counterfactual Day Review','Nightly retro.','Frontal Lobe','Learn instead of react.','roadmap','low',0,NULL,NULL,NULL,false),
    ('trusted_human_failover','Trusted-Human Failover','Escalate to second adult.','System','No single point of human failure.','roadmap','critical',0,NULL,NULL,NULL,false)
  ) AS g(slug, title, description, brain_region, why_it_matters,
         category, severity_on_fail, max_retries, schedule_cron,
         expected_max_gap_seconds, owner_route, enabled)
  ON CONFLICT (family_id, slug) DO NOTHING;
  RETURN NEW;
END;
$fn$;

-- pg_cron registrations ---------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $do$
DECLARE
  _names text[] := ARRAY[
    'medo-watchdog-every-minute','medo-watchdog-canary-sql-every-minute',
    'medo-daily-reminders-every-hour-day','medo-rolling-horizon-daily','medo-proactive-prep-daily',
    'medo-custom-reminders-every-minute','medo-backup-db-weekly','medo-backup-storage-weekly',
    'medo-build-memory-nightly','medo-day-rollover-hourly','medo-drive-poll-every-15min',
    'medo-health-monitor-every-2min','medo-escalate-unack-every-minute','medo-kid-ui-nudges-every-minute',
    'medo-executive-scaffold-every-5min','medo-sensory-protection-every-3min','medo-linguistic-mirror-every-minute'
  ];
  _name text;
BEGIN
  FOREACH _name IN ARRAY _names LOOP
    BEGIN PERFORM cron.unschedule(_name); EXCEPTION WHEN OTHERS THEN NULL; END;
  END LOOP;

  PERFORM cron.schedule('medo-watchdog-canary-sql-every-minute','* * * * *',
    $sql$SELECT public.run_watchdog_canary_sql();$sql$);

  PERFORM cron.schedule('medo-watchdog-every-minute','* * * * *',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/watchdog',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-daily-reminders-every-hour-day','0 6-22 * * *',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/daily-reminders',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-rolling-horizon-daily','0 4 * * *',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/rolling-horizon',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-proactive-prep-daily','15 5 * * *',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/proactive-prep',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-custom-reminders-every-minute','* * * * *',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/reminders',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-backup-db-weekly','0 3 * * 0',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/backup-db',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-backup-storage-weekly','30 3 * * 0',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/backup-storage',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-build-memory-nightly','30 2 * * *',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/build-memory',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-day-rollover-hourly','15 * * * *',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/day-rollover',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-drive-poll-every-15min','*/15 * * * *',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/drive-poll',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-health-monitor-every-2min','*/2 * * * *',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/health-monitor',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-escalate-unack-every-minute','* * * * *',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/escalate-unack',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-kid-ui-nudges-every-minute','* * * * *',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/kid-ui-nudges',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-executive-scaffold-every-5min','*/5 * * * *',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/executive-scaffold',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-sensory-protection-every-3min','*/3 * * * *',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/sensory-protection',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);

  PERFORM cron.schedule('medo-linguistic-mirror-every-minute','* * * * *',
    $sql$SELECT net.http_post(url:='https://elija.lovable.app/api/public/cron/linguistic-mirror',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$);
END $do$;
