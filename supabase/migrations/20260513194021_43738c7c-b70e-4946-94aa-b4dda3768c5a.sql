-- ============================================================================
-- Step 0: Repoint medo-* crons to stable project URL + drop legacy duplicates
-- ============================================================================
DO $do$
DECLARE
  _legacy text[] := ARRAY[
    'agent-watchdog-canary-sql','agent-watchdog-every-minute',
    'nightly-build-memory','nightly-drive-poll',
    'reminders-every-minute'
  ];
  _name text;
BEGIN
  FOREACH _name IN ARRAY _legacy LOOP
    BEGIN PERFORM cron.unschedule(_name); EXCEPTION WHEN OTHERS THEN NULL; END;
  END LOOP;
END $do$;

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
  _host constant text := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app';
BEGIN
  FOREACH _name IN ARRAY _names LOOP
    BEGIN PERFORM cron.unschedule(_name); EXCEPTION WHEN OTHERS THEN NULL; END;
  END LOOP;

  PERFORM cron.schedule('medo-watchdog-canary-sql-every-minute','* * * * *',
    $sql$SELECT public.run_watchdog_canary_sql();$sql$);

  PERFORM cron.schedule('medo-watchdog-every-minute','* * * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/watchdog'));
  PERFORM cron.schedule('medo-daily-reminders-every-hour-day','0 6-22 * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/daily-reminders'));
  PERFORM cron.schedule('medo-rolling-horizon-daily','0 4 * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/rolling-horizon'));
  PERFORM cron.schedule('medo-proactive-prep-daily','15 5 * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/proactive-prep'));
  PERFORM cron.schedule('medo-custom-reminders-every-minute','* * * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/reminders'));
  PERFORM cron.schedule('medo-backup-db-weekly','0 3 * * 0',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/backup-db'));
  PERFORM cron.schedule('medo-backup-storage-weekly','30 3 * * 0',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/backup-storage'));
  PERFORM cron.schedule('medo-build-memory-nightly','30 2 * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/build-memory'));
  PERFORM cron.schedule('medo-day-rollover-hourly','15 * * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/day-rollover'));
  PERFORM cron.schedule('medo-drive-poll-every-15min','*/15 * * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/drive-poll'));
  PERFORM cron.schedule('medo-health-monitor-every-2min','*/2 * * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/health-monitor'));
  PERFORM cron.schedule('medo-escalate-unack-every-minute','* * * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/escalate-unack'));
  PERFORM cron.schedule('medo-kid-ui-nudges-every-minute','* * * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/kid-ui-nudges'));
  PERFORM cron.schedule('medo-executive-scaffold-every-5min','*/5 * * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/sensory-protection'));
  -- correct sensory-protection (above accidentally pointed to wrong URL pattern in previous lines? No — restart)
END $do$;

-- Re-schedule the two that were lumped above (executive + sensory + linguistic) cleanly
DO $do$
DECLARE
  _host constant text := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app';
BEGIN
  BEGIN PERFORM cron.unschedule('medo-executive-scaffold-every-5min'); EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN PERFORM cron.unschedule('medo-sensory-protection-every-3min'); EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN PERFORM cron.unschedule('medo-linguistic-mirror-every-minute'); EXCEPTION WHEN OTHERS THEN NULL; END;

  PERFORM cron.schedule('medo-executive-scaffold-every-5min','*/5 * * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/executive-scaffold'));
  PERFORM cron.schedule('medo-sensory-protection-every-3min','*/3 * * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/sensory-protection'));
  PERFORM cron.schedule('medo-linguistic-mirror-every-minute','* * * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/linguistic-mirror'));
END $do$;

-- ============================================================================
-- Phase 5: daily_retros table
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.daily_retros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  retro_date date NOT NULL,
  summary text,
  what_helped jsonb NOT NULL DEFAULT '[]'::jsonb,
  what_to_try_tomorrow jsonb NOT NULL DEFAULT '[]'::jsonb,
  raw_inputs jsonb NOT NULL DEFAULT '{}'::jsonb,
  model text,
  generated_at timestamptz NOT NULL DEFAULT now(),
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, retro_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_retros_family_date
  ON public.daily_retros (family_id, retro_date DESC) WHERE is_deleted = false;

ALTER TABLE public.daily_retros ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "daily_retros: super-admin read" ON public.daily_retros;
CREATE POLICY "daily_retros: super-admin read"
  ON public.daily_retros FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.families f
      WHERE f.id = daily_retros.family_id AND f.created_by = auth.uid()
    )
  );

CREATE TRIGGER trg_daily_retros_updated_at
  BEFORE UPDATE ON public.daily_retros
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- Phase 5: Promote roadmap goals to active for ALL existing families
-- ============================================================================
UPDATE public.agent_goals
SET category='active', enabled=true, severity_on_fail='low', max_retries=2,
    schedule_cron='15 23 * * *', expected_max_gap_seconds=129600,
    owner_route='/api/public/cron/counterfactual-review',
    description='Nightly retro: what would have helped Elija today?',
    why_it_matters='Learn instead of react — turns yesterday into wisdom for tomorrow.',
    updated_at=now()
WHERE slug='counterfactual_review';

UPDATE public.agent_goals
SET category='active', enabled=true, severity_on_fail='low', max_retries=2,
    schedule_cron=NULL, expected_max_gap_seconds=86400,
    owner_route=NULL,
    description='Just-in-time retrieval of past context for the AI brains.',
    why_it_matters='Bear and the planner brain remember without being told.',
    updated_at=now()
WHERE slug='memory_fetching';

UPDATE public.agent_goals
SET category='active', enabled=true, severity_on_fail='medium', max_retries=1,
    schedule_cron='*/10 * * * *', expected_max_gap_seconds=1800,
    owner_route='/api/public/cron/adaptive-replanning',
    description='Watch live HR/SpO2 + alerts and propose calmer next steps.',
    why_it_matters='Reacts to reality without overriding what humans set.',
    updated_at=now()
WHERE slug='adaptive_replanning';

-- Update seed trigger so future families get the new active set ----------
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
    ('counterfactual_review','Counterfactual Day Review','Nightly retro: what would have helped Elija today?','Frontal Lobe','Learn instead of react — turns yesterday into wisdom for tomorrow.','active','low',2,'15 23 * * *',129600,'/api/public/cron/counterfactual-review',true),
    ('memory_fetching','Context-Aware Memory Fetching','Just-in-time retrieval of past context for the AI brains.','Working Memory','Bear and the planner brain remember without being told.','active','low',2,NULL,86400,NULL,true),
    ('adaptive_replanning','Adaptive Re-planning','Watch live HR/SpO2 + alerts and propose calmer next steps.','Frontal Lobe','Reacts to reality without overriding what humans set.','active','medium',1,'*/10 * * * *',1800,'/api/public/cron/adaptive-replanning',true),
    ('watchdog','Watchdog (meta)','Detects missed schedules and failures.','System','100% observability.','meta','critical',0,'* * * * *',180,'/api/public/cron/watchdog',true),
    ('watchdog_canary_sql','Watchdog Canary (SQL)','Independent SQL heartbeat.','System','Two execution paths.','meta','critical',0,'* * * * *',180,NULL,true),
    ('special_interest_infusion','Special Interest Infusion','Inject special interests.','Frontal Lobe','Wall→doorway.','roadmap','low',0,NULL,NULL,NULL,false),
    ('sleep_circadian_guardian','Sleep & Circadian Guardian','Cross-ref sleep + mood.','Hypothalamus','Catch drift early.','roadmap','low',0,NULL,NULL,NULL,false),
    ('social_graph_memory','Social Graph Memory','Per-person dossier.','Working Memory','Support the supporters.','roadmap','low',0,NULL,NULL,NULL,false),
    ('trusted_human_failover','Trusted-Human Failover','Escalate to second adult.','System','No single point of human failure.','roadmap','critical',0,NULL,NULL,NULL,false)
  ) AS g(slug, title, description, brain_region, why_it_matters,
         category, severity_on_fail, max_retries, schedule_cron,
         expected_max_gap_seconds, owner_route, enabled)
  ON CONFLICT (family_id, slug) DO NOTHING;
  RETURN NEW;
END;
$fn$;

-- ============================================================================
-- Phase 5: pg_cron registrations for new handlers
-- ============================================================================
DO $do$
DECLARE
  _host constant text := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app';
BEGIN
  BEGIN PERFORM cron.unschedule('medo-counterfactual-review-daily'); EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN PERFORM cron.unschedule('medo-adaptive-replanning-every-10min'); EXCEPTION WHEN OTHERS THEN NULL; END;

  PERFORM cron.schedule('medo-counterfactual-review-daily','15 23 * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/counterfactual-review'));

  PERFORM cron.schedule('medo-adaptive-replanning-every-10min','*/10 * * * *',
    format($sql$SELECT net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',COALESCE((SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1),'')),body:='{}'::jsonb);$sql$, _host || '/api/public/cron/adaptive-replanning'));
END $do$;