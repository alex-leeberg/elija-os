
-- Phase 7.1 — Sleep & Circadian Guardian
-- 1) Daily aggregate cache for the SleepRibbon + drift detection.
CREATE TABLE IF NOT EXISTS public.sleep_circadian_signals_daily (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  day_date date NOT NULL,
  sleep_minutes integer,
  sleep_score_avg numeric,
  sleep_phase_dominant text,
  drift_minutes_vs_7d integer,
  alert_kind text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  computed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, day_date)
);

CREATE INDEX IF NOT EXISTS idx_sleep_signals_family_date
  ON public.sleep_circadian_signals_daily (family_id, day_date DESC);

ALTER TABLE public.sleep_circadian_signals_daily ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members read sleep signals" ON public.sleep_circadian_signals_daily;
CREATE POLICY "members read sleep signals"
ON public.sleep_circadian_signals_daily
FOR SELECT TO authenticated
USING (public.is_family_member(family_id));

DROP POLICY IF EXISTS "managers write sleep signals" ON public.sleep_circadian_signals_daily;
CREATE POLICY "managers write sleep signals"
ON public.sleep_circadian_signals_daily
FOR ALL TO authenticated
USING (public.can_manage_family(family_id))
WITH CHECK (public.can_manage_family(family_id));

CREATE TRIGGER trg_sleep_signals_updated_at
BEFORE UPDATE ON public.sleep_circadian_signals_daily
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2) Activate the previously-roadmapped goal across all families.
UPDATE public.agent_goals
   SET category='active',
       enabled=true,
       severity_on_fail='medium',
       max_retries=2,
       schedule_cron='*/15 * * * *',
       expected_max_gap_seconds=1800,
       owner_route='/api/public/cron/sleep-guardian',
       description='Watch nightly sleep totals and bedtime drift; gently shift the next morning if the rhythm slipped.',
       why_it_matters='If the rhythm slips, the bear softens the morning instead of forcing it.'
 WHERE slug='sleep_circadian_guardian';

-- 3) Make the seeder match for any future family.
CREATE OR REPLACE FUNCTION public.tg_seed_agent_goals_for_family()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    ('agent_rca','Self-Healing Brain (RCA)','Autonomous root-cause + safe remediation.','System','Diagnose before waking the human.','meta','medium',2,'*/2 * * * *',300,'/api/public/cron/agent-rca',true),
    ('watchdog','Watchdog (meta)','Detects missed schedules and failures.','System','100% observability.','meta','critical',0,'* * * * *',180,'/api/public/cron/watchdog',true),
    ('watchdog_canary_sql','Watchdog Canary (SQL)','Independent SQL heartbeat.','System','Two execution paths.','meta','critical',0,'* * * * *',180,NULL,true),
    ('sleep_circadian_guardian','Sleep & Circadian Guardian','Watch nightly sleep totals and bedtime drift; gently shift the next morning if the rhythm slipped.','Hypothalamus','If the rhythm slips, the bear softens the morning instead of forcing it.','active','medium',2,'*/15 * * * *',1800,'/api/public/cron/sleep-guardian',true),
    ('special_interest_infusion','Special Interest Infusion','Inject special interests.','Frontal Lobe','Wall→doorway.','roadmap','low',0,NULL,NULL,NULL,false),
    ('social_graph_memory','Social Graph Memory','Per-person dossier.','Working Memory','Support the supporters.','roadmap','low',0,NULL,NULL,NULL,false),
    ('trusted_human_failover','Trusted-Human Failover','Escalate to second adult.','System','No single point of human failure.','roadmap','critical',0,NULL,NULL,NULL,false)
  ) AS g(slug, title, description, brain_region, why_it_matters,
         category, severity_on_fail, max_retries, schedule_cron,
         expected_max_gap_seconds, owner_route, enabled)
  ON CONFLICT (family_id, slug) DO NOTHING;
  RETURN NEW;
END;
$function$;

-- 4) Register the new cron job using apikey pattern (Step 0.5 convention).
DO $$
DECLARE
  _host text := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app';
  _anon text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsdGp3bXR3d25qcWxrdGtxaGl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTI1MTEsImV4cCI6MjA5Mjk4ODUxMX0.s9KAOSG3XI4CsmQXfitOQV4-QBmcEjEsmlMEX6xv16M';
  _headers jsonb;
BEGIN
  _headers := jsonb_build_object('Content-Type','application/json','apikey',_anon);
  PERFORM cron.schedule(
    'medo-sleep-guardian-every-15min',
    '*/15 * * * *',
    format(
      $sql$SELECT net.http_post(url := %L, headers := %L::jsonb, body := '{}'::jsonb);$sql$,
      _host || '/api/public/cron/sleep-guardian',
      _headers::text
    )
  );
END $$;
