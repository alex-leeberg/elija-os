-- =========================================================================
-- AGENTIC WATCHDOG — Step 0 Cleanup + Phase 3 Schema
-- =========================================================================

-- ---- 1. Promote 6 goal slugs from 'pending'/missing → 'active' ---------
-- Add 3 missing silent crons (build_memory, day_rollover, drive_poll) and
-- promote 3 Pending goals (health_monitoring, real_world_escalation,
-- direct_kid_ui) to active with proper schedule + gap.

INSERT INTO public.agent_goals
  (family_id, slug, title, description, brain_region, why_it_matters,
   category, severity_on_fail, max_retries, schedule_cron,
   expected_max_gap_seconds, owner_route, enabled)
SELECT f.id, g.slug, g.title, g.description, g.brain_region, g.why_it_matters,
       g.category, g.severity_on_fail, g.max_retries, g.schedule_cron,
       g.expected_max_gap_seconds, g.owner_route, g.enabled
FROM public.families f
CROSS JOIN (VALUES
  ('memory_consolidation','Nightly Memory Consolidation',
    'Embed yesterday''s logbook, docs, and family events into long-term memory.',
    'Working Memory','Without consolidation, the AI forgets context overnight.',
    'active','medium',2,'30 2 * * *',172800,'/api/public/cron/build-memory',true),
  ('day_rollover','Day Rollover Sweep',
    'Sweep stale uncompleted planner items at the day boundary.',
    'Frontal Lobe','Keeps history clean and prevents wrong carry-forward.',
    'active','low',2,'15 * * * *',7200,'/api/public/cron/day-rollover',true),
  ('drive_inbox_ocr','Google Drive Inbox OCR',
    'Poll Drive folders, OCR new docs, file them automatically.',
    'Working Memory','Effortless capture of every paper memory.',
    'active','low',2,'*/15 * * * *',3600,'/api/public/cron/drive-poll',true),
  ('kid_ui_nudges_dispatch','Kid-UI Nudge Dispatch',
    'Push due Kid-UI nudges to the realtime channel.',
    'Frontal Lobe','Co-regulation in the moment of need.',
    'active','medium',1,'* * * * *',300,'/api/public/cron/kid-ui-nudges',true),
  ('escalation_dispatch','Real-World Escalation SMS',
    'SMS the Super-Admin when a critical alert sits unack''d > 5min.',
    'System','Bridges the digital→physical gap when no one is in the app.',
    'active','critical',0,'* * * * *',180,'/api/public/cron/escalate-unack',true),
  ('health_monitoring_active','Live Health Monitoring',
    'Continuously check Apple Watch HR/SpO2 against family thresholds.',
    'Thalamus','Catches dysregulation before Elija can name it.',
    'active','critical',0,'*/2 * * * *',600,'/api/public/cron/health-monitor',true)
) AS g(slug, title, description, brain_region, why_it_matters,
       category, severity_on_fail, max_retries, schedule_cron,
       expected_max_gap_seconds, owner_route, enabled)
WHERE NOT f.is_deleted
ON CONFLICT (family_id, slug) DO NOTHING;

-- Promote the previously-seeded Pending placeholders so the dashboard's
-- ORDER list (health_monitoring / real_world_escalation / direct_kid_ui)
-- shows them as Live by linking them to the new active goals via metadata.
UPDATE public.agent_goals
SET category = 'active',
    enabled = true,
    schedule_cron = '*/2 * * * *',
    expected_max_gap_seconds = 600,
    severity_on_fail = 'critical',
    owner_route = '/api/public/cron/health-monitor'
WHERE slug = 'health_monitoring' AND is_deleted = false;

UPDATE public.agent_goals
SET category = 'active',
    enabled = true,
    schedule_cron = '* * * * *',
    expected_max_gap_seconds = 180,
    severity_on_fail = 'critical',
    owner_route = '/api/public/cron/escalate-unack'
WHERE slug = 'real_world_escalation' AND is_deleted = false;

UPDATE public.agent_goals
SET category = 'active',
    enabled = true,
    schedule_cron = '* * * * *',
    expected_max_gap_seconds = 300,
    severity_on_fail = 'medium',
    owner_route = '/api/public/cron/kid-ui-nudges'
WHERE slug = 'direct_kid_ui' AND is_deleted = false;

-- ---- 2. Auto-seed agent_goals on new family creation -------------------

CREATE OR REPLACE FUNCTION public.tg_seed_agent_goals_for_family()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.agent_goals
    (family_id, slug, title, description, brain_region, why_it_matters,
     category, severity_on_fail, max_retries, schedule_cron,
     expected_max_gap_seconds, owner_route, enabled)
  SELECT NEW.id, g.slug, g.title, g.description, g.brain_region, g.why_it_matters,
         g.category, g.severity_on_fail, g.max_retries, g.schedule_cron,
         g.expected_max_gap_seconds, g.owner_route, g.enabled
  FROM (VALUES
    -- Active (instrumented)
    ('daily_data_harvesting','Daily Data Harvesting','Ensure admins log mood, sleep, and notes daily.',
      'Working Memory','Without a daily baseline, Medo is blind to drift.',
      'active','medium',2,'0 6-22 * * *',7200,'/api/public/cron/daily-reminders',true),
    ('proactive_planning_horizon','Proactive Planning — Rolling Horizon',
      'Keep the rolling 3-day horizon gap-filled and optimized.',
      'Frontal Lobe','Removes daily decision fatigue.',
      'active','medium',2,'0 4 * * *',172800,'/api/public/cron/rolling-horizon',true),
    ('proactive_planning_prep','Proactive Planning — Multi-day Prep',
      'Detect upcoming events and prep them.','Frontal Lobe','Surfaces risk windows early.',
      'active','medium',2,'15 5 * * *',172800,'/api/public/cron/proactive-prep',true),
    ('custom_reminders','Custom Reminders Dispatch','Execute parent-set alarms.',
      'Frontal Lobe','Trust that scheduled fires.',
      'active','medium',1,'* * * * *',300,'/api/public/cron/reminders',true),
    ('backup_db','System Resilience — DB Backup','Weekly NDJSON backup.',
      'System','Disaster recovery insurance.',
      'active','medium',2,'0 3 * * 0',691200,'/api/public/cron/backup-db',true),
    ('backup_storage','System Resilience — Storage Mirror','Weekly storage mirror.',
      'System','Disaster recovery insurance for files.',
      'active','medium',2,'30 3 * * 0',691200,'/api/public/cron/backup-storage',true),
    ('memory_consolidation','Nightly Memory Consolidation','Embed yesterday''s data.',
      'Working Memory','Without consolidation the AI forgets overnight.',
      'active','medium',2,'30 2 * * *',172800,'/api/public/cron/build-memory',true),
    ('day_rollover','Day Rollover Sweep','Sweep stale planner items at day boundary.',
      'Frontal Lobe','Keeps history clean.',
      'active','low',2,'15 * * * *',7200,'/api/public/cron/day-rollover',true),
    ('drive_inbox_ocr','Google Drive Inbox OCR','Poll Drive + OCR new docs.',
      'Working Memory','Effortless paper capture.',
      'active','low',2,'*/15 * * * *',3600,'/api/public/cron/drive-poll',true),
    ('health_monitoring','Live Health Monitoring','Watch Apple HR/SpO2.',
      'Thalamus','Catch dysregulation early.',
      'active','critical',0,'*/2 * * * *',600,'/api/public/cron/health-monitor',true),
    ('real_world_escalation','Real-World Escalation SMS','SMS Super-Admin on unack''d crit alerts.',
      'System','Bridge digital→physical.',
      'active','critical',0,'* * * * *',180,'/api/public/cron/escalate-unack',true),
    ('direct_kid_ui','Direct Kid-UI Interaction','Push due nudges to Kid UI realtime.',
      'Frontal Lobe','Co-regulation in the moment.',
      'active','medium',1,'* * * * *',300,'/api/public/cron/kid-ui-nudges',true),
    ('watchdog','Watchdog (meta)','Detects missed schedules and failures.',
      'System','100% observability.',
      'meta','critical',0,'* * * * *',180,'/api/public/cron/watchdog',true),
    ('watchdog_canary_sql','Watchdog Canary (SQL)','Independent SQL heartbeat.',
      'System','Two execution paths.',
      'meta','critical',0,'* * * * *',180,NULL,true),
    -- Roadmap
    ('adaptive_replanning','Adaptive Re-planning','Adjust plan from signals.',
      'Frontal Lobe','React to reality.','roadmap','low',0,NULL,NULL,NULL,false),
    ('executive_scaffolding','Executive Scaffolding','Auto-break complex tasks.',
      'Frontal Lobe','Compensates for working-memory load.','roadmap','low',0,NULL,NULL,NULL,false),
    ('sensory_protection','Sensory / Contextual Protection','Predict overload.',
      'Thalamus','Prevent meltdowns.','roadmap','low',0,NULL,NULL,NULL,false),
    ('memory_fetching','Context-Aware Memory Fetching','Surface past context.',
      'Working Memory','Just-in-time recall.','roadmap','low',0,NULL,NULL,NULL,false),
    ('special_interest_infusion','Special Interest Infusion','Inject special interests.',
      'Frontal Lobe','Wall→doorway.','roadmap','low',0,NULL,NULL,NULL,false),
    ('sleep_circadian_guardian','Sleep & Circadian Guardian','Cross-ref sleep + mood.',
      'Hypothalamus','Catch drift early.','roadmap','low',0,NULL,NULL,NULL,false),
    ('social_graph_memory','Social Graph Memory','Per-person dossier.',
      'Working Memory','Support the supporters.','roadmap','low',0,NULL,NULL,NULL,false),
    ('linguistic_mirror','Linguistic Mirror','Learn vocabulary; rewrite UI.',
      'Frontal Lobe','Less expressive load.','roadmap','low',0,NULL,NULL,NULL,false),
    ('counterfactual_review','Counterfactual Day Review','Nightly retro.',
      'Frontal Lobe','Learn instead of react.','roadmap','low',0,NULL,NULL,NULL,false),
    ('trusted_human_failover','Trusted-Human Failover','Escalate to second adult.',
      'System','No single point of human failure.','roadmap','critical',0,NULL,NULL,NULL,false)
  ) AS g(slug, title, description, brain_region, why_it_matters,
         category, severity_on_fail, max_retries, schedule_cron,
         expected_max_gap_seconds, owner_route, enabled)
  ON CONFLICT (family_id, slug) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_seed_agent_goals_for_family ON public.families;
CREATE TRIGGER trg_seed_agent_goals_for_family
AFTER INSERT ON public.families
FOR EACH ROW EXECUTE FUNCTION public.tg_seed_agent_goals_for_family();

-- ---- 3. SQL canary opens its own alert when Worker watchdog is stale ---
-- Replaces the simple UPDATE-only canary with one that ALSO inserts an
-- agent_goal_alerts row when (now - watchdog.last_run_at) > 5 min.

SELECT cron.unschedule('agent-watchdog-canary-sql')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'agent-watchdog-canary-sql');

CREATE OR REPLACE FUNCTION public.run_watchdog_canary_sql()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE r RECORD;
BEGIN
  -- 1) Stamp the canary heartbeat on every family
  UPDATE public.agent_goals
     SET last_run_at = now(),
         last_status = 'success',
         last_error = NULL,
         total_runs = total_runs + 1,
         consecutive_failures = 0
   WHERE slug = 'watchdog_canary_sql'
     AND enabled = true
     AND is_deleted = false;

  -- 2) For every family where the Worker watchdog is stale > 5 min and no
  --    open watchdog_dead alert exists, open one. Pure SQL — survives a
  --    fully dead Worker.
  FOR r IN
    SELECT g.id AS goal_id, g.family_id, g.last_run_at, g.title
      FROM public.agent_goals g
     WHERE g.slug = 'watchdog'
       AND g.enabled = true
       AND g.is_deleted = false
       AND (g.last_run_at IS NULL OR g.last_run_at < now() - interval '5 minutes')
       AND NOT EXISTS (
         SELECT 1 FROM public.agent_goal_alerts a
          WHERE a.goal_id = g.id AND a.closed_at IS NULL
       )
  LOOP
    INSERT INTO public.agent_goal_alerts
      (goal_id, family_id, kind, severity, channel,
       error, consecutive_failures_at_open, lovable_prompt, metadata)
    VALUES
      (r.goal_id, r.family_id, 'watchdog_dead', 'critical', 'web',
       'Watchdog has not reported in > 5 minutes. Detected by SQL canary.',
       0,
       E'Hello Lovable, the Worker watchdog at /api/public/cron/watchdog has not run for >5min. Investigate: cron registration, secret, or Worker availability. The SQL canary is opening this alert because the Worker itself cannot.',
       jsonb_build_object('opened_by','sql_canary'));
  END LOOP;
END;
$$;

SELECT cron.schedule(
  'agent-watchdog-canary-sql',
  '* * * * *',
  $cron$ SELECT public.run_watchdog_canary_sql(); $cron$
);

-- ---- 4. Kid-UI nudges table -------------------------------------------

CREATE TABLE public.kid_ui_nudges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  scheduled_for timestamptz NOT NULL,
  nudge_type text NOT NULL DEFAULT 'gentle',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  dispatched_at timestamptz,
  acknowledged_at timestamptz,
  created_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_kid_ui_nudges_due
  ON public.kid_ui_nudges(family_id, scheduled_for)
  WHERE dispatched_at IS NULL AND is_deleted = false;

ALTER TABLE public.kid_ui_nudges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read kid nudges"
ON public.kid_ui_nudges FOR SELECT TO authenticated
USING (is_family_member(family_id) AND is_deleted = false);

CREATE POLICY "managers write kid nudges"
ON public.kid_ui_nudges FOR INSERT TO authenticated
WITH CHECK (can_manage_family(family_id));

CREATE POLICY "managers update kid nudges"
ON public.kid_ui_nudges FOR UPDATE TO authenticated
USING (can_manage_family(family_id))
WITH CHECK (can_manage_family(family_id));

CREATE TRIGGER trg_kid_ui_nudges_updated_at
BEFORE UPDATE ON public.kid_ui_nudges
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER PUBLICATION supabase_realtime ADD TABLE public.kid_ui_nudges;