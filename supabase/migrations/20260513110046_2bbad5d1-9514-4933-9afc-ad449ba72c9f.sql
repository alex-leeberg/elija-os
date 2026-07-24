-- =========================================================================
-- AGENTIC WATCHDOG PHASE 1
-- =========================================================================

-- ---- 1. Schedule the silent crons --------------------------------------

-- Daily-reminders: hourly during waking hours (UTC 06–22). Route is idempotent
-- (claimWebL1IfDue prevents double posting), so over-firing is safe.
SELECT cron.schedule(
  'daily-reminders-hourly',
  '0 6-22 * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://elija.lovable.app/api/public/cron/daily-reminders',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-cron-secret', (SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $cron$
);

-- Reminders dispatcher: every minute (time-precise per-family timezone gating).
SELECT cron.schedule(
  'reminders-every-minute',
  '* * * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://elija.lovable.app/api/public/cron/reminders',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-cron-secret', (SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $cron$
);

-- ---- 2. Goal / run / alert model ---------------------------------------

CREATE TABLE public.agent_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  slug text NOT NULL,
  title text NOT NULL,
  description text,
  brain_region text,
  why_it_matters text,
  category text NOT NULL CHECK (category IN ('active','pending','roadmap','meta')),
  severity_on_fail text NOT NULL DEFAULT 'medium' CHECK (severity_on_fail IN ('low','medium','critical')),
  enabled boolean NOT NULL DEFAULT true,
  schedule_cron text,
  expected_max_gap_seconds integer,
  max_retries integer NOT NULL DEFAULT 2,
  consecutive_failures integer NOT NULL DEFAULT 0,
  total_failures integer NOT NULL DEFAULT 0,
  total_runs integer NOT NULL DEFAULT 0,
  last_run_at timestamptz,
  next_run_at timestamptz,
  last_status text CHECK (last_status IN ('success','failed','running','unknown')),
  last_error text,
  last_duration_ms integer,
  owner_route text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, slug)
);
CREATE INDEX idx_agent_goals_family ON public.agent_goals(family_id) WHERE is_deleted = false;
CREATE INDEX idx_agent_goals_enabled ON public.agent_goals(enabled, last_run_at);

CREATE TABLE public.agent_goal_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id uuid NOT NULL REFERENCES public.agent_goals(id) ON DELETE CASCADE,
  family_id uuid NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status text NOT NULL CHECK (status IN ('started','success','failed')),
  duration_ms integer,
  http_status integer,
  error text,
  payload_summary jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX idx_agent_goal_runs_goal ON public.agent_goal_runs(goal_id, started_at DESC);
CREATE INDEX idx_agent_goal_runs_family ON public.agent_goal_runs(family_id, started_at DESC);

CREATE TABLE public.agent_goal_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id uuid NOT NULL REFERENCES public.agent_goals(id) ON DELETE CASCADE,
  family_id uuid NOT NULL,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  kind text NOT NULL CHECK (kind IN ('failure','missed_schedule','watchdog_dead')),
  severity text NOT NULL CHECK (severity IN ('low','medium','critical')),
  channel text NOT NULL CHECK (channel IN ('web','sms','both')),
  dispatched_to jsonb NOT NULL DEFAULT '[]'::jsonb,
  twilio_sids text[] NOT NULL DEFAULT '{}'::text[],
  error text,
  consecutive_failures_at_open integer NOT NULL DEFAULT 1,
  lovable_prompt text,
  acknowledged_at timestamptz,
  acknowledged_by uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX idx_agent_goal_alerts_open ON public.agent_goal_alerts(goal_id) WHERE closed_at IS NULL;
CREATE INDEX idx_agent_goal_alerts_family ON public.agent_goal_alerts(family_id, opened_at DESC);

-- updated_at trigger for goals
CREATE OR REPLACE FUNCTION public.tg_agent_goals_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TRIGGER trg_agent_goals_updated_at
BEFORE UPDATE ON public.agent_goals
FOR EACH ROW EXECUTE FUNCTION public.tg_agent_goals_updated_at();

-- ---- 3. RLS -------------------------------------------------------------

ALTER TABLE public.agent_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_goal_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_goal_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read goals"
ON public.agent_goals FOR SELECT TO authenticated
USING (is_family_member(family_id) AND is_deleted = false);

CREATE POLICY "managers toggle goals"
ON public.agent_goals FOR UPDATE TO authenticated
USING (can_manage_family(family_id))
WITH CHECK (can_manage_family(family_id));

CREATE POLICY "members read goal runs"
ON public.agent_goal_runs FOR SELECT TO authenticated
USING (is_family_member(family_id));

CREATE POLICY "members read goal alerts"
ON public.agent_goal_alerts FOR SELECT TO authenticated
USING (is_family_member(family_id));

CREATE POLICY "managers ack goal alerts"
ON public.agent_goal_alerts FOR UPDATE TO authenticated
USING (can_manage_family(family_id))
WITH CHECK (can_manage_family(family_id));

-- ---- 4. Seed goals for every existing family ---------------------------

INSERT INTO public.agent_goals
  (family_id, slug, title, description, brain_region, why_it_matters,
   category, severity_on_fail, max_retries, schedule_cron,
   expected_max_gap_seconds, owner_route, enabled)
SELECT f.id, g.slug, g.title, g.description, g.brain_region, g.why_it_matters,
       g.category, g.severity_on_fail, g.max_retries, g.schedule_cron,
       g.expected_max_gap_seconds, g.owner_route, g.enabled
FROM public.families f
CROSS JOIN (VALUES
  -- Active capabilities (instrumented, watchdogged)
  ('daily_data_harvesting','Daily Data Harvesting',
    'Ensure admins log mood, sleep, and notes daily.',
    'Working Memory','Without a daily baseline, Medo is blind to drift.',
    'active','medium',2,'0 6-22 * * *',7200,'/api/public/cron/daily-reminders',true),
  ('proactive_planning_horizon','Proactive Planning — Rolling Horizon',
    'Keep the rolling 3-day horizon gap-filled and optimized.',
    'Frontal Lobe','Removes daily decision fatigue from parents.',
    'active','medium',2,'0 4 * * *',172800,'/api/public/cron/rolling-horizon',true),
  ('proactive_planning_prep','Proactive Planning — Multi-day Prep',
    'Detect upcoming notable events and prep them ahead of time.',
    'Frontal Lobe','Surfaces risk windows before they hit.',
    'active','medium',2,'15 5 * * *',172800,'/api/public/cron/proactive-prep',true),
  ('custom_reminders','Custom Reminders Dispatch',
    'Execute manual parent-set alarms (web + SMS, time-precise).',
    'Frontal Lobe','Parents must trust that what they scheduled fires.',
    'active','medium',1,'* * * * *',300,'/api/public/cron/reminders',true),
  ('backup_db','System Resilience — DB Backup to R2',
    'Weekly NDJSON backup of every public.* table + auth.users.',
    'System','Disaster recovery insurance.',
    'active','medium',2,'0 3 * * 0',691200,'/api/public/cron/backup-db',true),
  ('backup_storage','System Resilience — Storage Mirror to R2',
    'Weekly mirror of Supabase storage buckets to R2.',
    'System','Disaster recovery insurance for files.',
    'active','medium',2,'30 3 * * 0',691200,'/api/public/cron/backup-storage',true),

  -- Meta (the watchdog itself + SQL canary)
  ('watchdog','Watchdog (meta)',
    'Detects missed schedules and failures, dispatches alerts.',
    'System','100% observability — silence is impossible.',
    'meta','critical',0,'* * * * *',180,'/api/public/cron/watchdog',true),
  ('watchdog_canary_sql','Watchdog Canary (SQL)',
    'Independent SQL heartbeat proving Postgres + cron are alive.',
    'System','Two execution paths — covers a dead Worker.',
    'meta','critical',0,'* * * * *',180,NULL,true),

  -- Pending Integration (code partly exists)
  ('health_monitoring','Health Monitoring (Apple Watch)',
    'Monitor heart rate / SpO2 and warn on stress spikes.',
    'Thalamus','Catch dysregulation before Elija can name it.',
    'pending','critical',0,NULL,NULL,NULL,false),
  ('direct_kid_ui','Direct Kid-UI Interaction',
    'Proactively communicate with Elija via his Kid UI.',
    'Frontal Lobe','Co-regulation in the moment of need.',
    'pending','medium',1,NULL,NULL,NULL,false),
  ('real_world_escalation','Real-World Escalation SMS',
    'Text parents to physically assist on hard signals.',
    'System','Bridge the digital → physical gap fast.',
    'pending','critical',0,NULL,NULL,NULL,false),

  -- Roadmap (designed, not built)
  ('adaptive_replanning','Adaptive Re-planning',
    'Adjust today''s plan from health/weather/feedback signals.',
    'Frontal Lobe','Remove decision fatigue, react to reality.',
    'roadmap','low',0,NULL,NULL,NULL,false),
  ('executive_scaffolding','Executive Scaffolding',
    'Auto-break complex tasks into visual micro-steps.',
    'Frontal Lobe','Compensates for working-memory load.',
    'roadmap','low',0,NULL,NULL,NULL,false),
  ('sensory_protection','Sensory / Contextual Protection',
    'Predict overload, propose Safe-Space buffers proactively.',
    'Thalamus','Prevent meltdowns before they cascade.',
    'roadmap','low',0,NULL,NULL,NULL,false),
  ('memory_fetching','Context-Aware Memory Fetching',
    'Surface relevant past context before similar moments.',
    'Working Memory','"Last time the red car helped" — on demand.',
    'roadmap','low',0,NULL,NULL,NULL,false),
  ('special_interest_infusion','Special Interest Infusion',
    'Inject current special interests into hard transitions.',
    'Frontal Lobe','Turns a wall into a doorway.',
    'roadmap','low',0,NULL,NULL,NULL,false),
  ('sleep_circadian_guardian','Sleep & Circadian Guardian',
    'Cross-reference Watch sleep + mood + bowel; dim Kid UI.',
    'Hypothalamus','Catches drift before it cascades.',
    'roadmap','low',0,NULL,NULL,NULL,false),
  ('social_graph_memory','Social Graph Memory',
    'Per-person dossier; surfaces lapsed relationships.',
    'Working Memory','Supports the people who support him.',
    'roadmap','low',0,NULL,NULL,NULL,false),
  ('linguistic_mirror','Linguistic Mirror',
    'Learn Elija''s vocabulary; rewrite UI prompts in his words.',
    'Frontal Lobe','Less expressive-language load.',
    'roadmap','low',0,NULL,NULL,NULL,false),
  ('counterfactual_review','Counterfactual Day Review',
    'Nightly retro: which interventions correlated with joy.',
    'Frontal Lobe','Medo learns instead of just reacting.',
    'roadmap','low',0,NULL,NULL,NULL,false),
  ('trusted_human_failover','Trusted-Human Failover',
    'Escalate unack''d critical events to a second adult.',
    'System','No single point of human failure.',
    'roadmap','critical',0,NULL,NULL,NULL,false)
) AS g(slug, title, description, brain_region, why_it_matters,
       category, severity_on_fail, max_retries, schedule_cron,
       expected_max_gap_seconds, owner_route, enabled)
WHERE NOT f.is_deleted
ON CONFLICT (family_id, slug) DO NOTHING;

-- ---- 5. Schedule the watchdog itself + SQL canary ----------------------

SELECT cron.schedule(
  'agent-watchdog-every-minute',
  '* * * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://elija.lovable.app/api/public/cron/watchdog',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-cron-secret', (SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $cron$
);

-- SQL-only canary — independent of the Worker. Touches its own goal row so
-- the Worker watchdog can compare "am I as fresh as the canary?".
SELECT cron.schedule(
  'agent-watchdog-canary-sql',
  '* * * * *',
  $cron$
  UPDATE public.agent_goals
     SET last_run_at = now(),
         last_status = 'success',
         last_error = NULL,
         total_runs = total_runs + 1,
         consecutive_failures = 0
   WHERE slug = 'watchdog_canary_sql'
     AND enabled = true;
  $cron$
);
