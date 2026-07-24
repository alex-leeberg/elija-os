-- 1. Super-admin helper (family creator)
CREATE OR REPLACE FUNCTION public.is_family_super_admin(_family_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.families
    WHERE id = _family_id
      AND created_by = auth.uid()
      AND is_deleted = false
  );
$$;
GRANT EXECUTE ON FUNCTION public.is_family_super_admin(uuid) TO authenticated;

-- 2. Global per-family Master Pause timer
ALTER TABLE public.family_settings
  ADD COLUMN IF NOT EXISTS ai_paused_until timestamptz;

-- 3. Per-module budgets / pause / LLM-flag on agent_goals
ALTER TABLE public.agent_goals
  ADD COLUMN IF NOT EXISTS is_llm boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS monthly_budget_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS spent_cents_current_month integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS paused_by_budget_at timestamptz,
  ADD COLUMN IF NOT EXISTS estimated_monthly_cost_eur numeric(6,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS budget_resets_at timestamptz NOT NULL DEFAULT (date_trunc('month', now()) + interval '1 month');

UPDATE public.agent_goals SET
  is_llm = true,
  monthly_budget_cents = CASE slug
    WHEN 'memory_consolidation'   THEN 200
    WHEN 'counterfactual_review'  THEN 100
    WHEN 'social_graph_memory'    THEN 100
    WHEN 'proactive_planning_prep'THEN 100
    ELSE 0
  END,
  estimated_monthly_cost_eur = CASE slug
    WHEN 'memory_consolidation'   THEN 2.00
    WHEN 'counterfactual_review'  THEN 1.00
    WHEN 'social_graph_memory'    THEN 1.00
    WHEN 'proactive_planning_prep'THEN 1.00
    ELSE 0
  END
WHERE slug IN ('memory_consolidation','counterfactual_review','social_graph_memory','proactive_planning_prep','memory_fetching');

CREATE OR REPLACE FUNCTION public.tg_seed_agent_goals_for_family()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  INSERT INTO public.agent_goals
    (family_id, slug, title, description, brain_region, why_it_matters,
     category, severity_on_fail, max_retries, schedule_cron,
     expected_max_gap_seconds, owner_route, enabled,
     is_llm, monthly_budget_cents, estimated_monthly_cost_eur)
  SELECT NEW.id, g.slug, g.title, g.description, g.brain_region, g.why_it_matters,
         g.category, g.severity_on_fail, g.max_retries, g.schedule_cron,
         g.expected_max_gap_seconds, g.owner_route, g.enabled,
         g.is_llm, g.monthly_budget_cents, g.estimated_monthly_cost_eur
  FROM (VALUES
    ('daily_data_harvesting','Daily Data Harvesting','Ensure admins log mood, sleep, and notes daily.','Working Memory','Without a daily baseline, Medo is blind to drift.','active','medium',2,'0 6-22 * * *',7200,'/api/public/cron/daily-reminders',true,false,0,0.0),
    ('proactive_planning_horizon','Proactive Planning — Rolling Horizon','Keep the rolling 3-day horizon gap-filled and optimized.','Frontal Lobe','Removes daily decision fatigue.','active','medium',2,'0 4 * * *',172800,'/api/public/cron/rolling-horizon',true,false,0,0.0),
    ('proactive_planning_prep','Proactive Planning — Multi-day Prep','Detect upcoming events and prep them.','Frontal Lobe','Surfaces risk windows early.','active','medium',2,'15 5 * * *',172800,'/api/public/cron/proactive-prep',true,true,100,1.0),
    ('custom_reminders','Custom Reminders Dispatch','Execute parent-set alarms.','Frontal Lobe','Trust that scheduled fires.','active','medium',1,'* * * * *',300,'/api/public/cron/reminders',true,false,0,0.0),
    ('backup_db','System Resilience — DB Backup','Weekly NDJSON backup.','System','Disaster recovery insurance.','active','medium',2,'0 3 * * 0',691200,'/api/public/cron/backup-db',true,false,0,0.0),
    ('backup_db_freshness','System Resilience — Backup Freshness Canary','Every 6h, verify a backup_db success landed in the last 25h.','System','Independent canary.','active','critical',0,'0 */6 * * *',90000,'/api/public/cron/backup-db-freshness',true,false,0,0.0),
    ('backup_storage','System Resilience — Storage Mirror','Weekly storage mirror.','System','Disaster recovery insurance for files.','active','medium',2,'30 3 * * 0',691200,'/api/public/cron/backup-storage',true,false,0,0.0),
    ('memory_consolidation','Nightly Memory Consolidation','Embed only new/changed rows since the last sync (delta-sync).','Working Memory','Without consolidation the AI forgets overnight.','active','medium',2,'30 2 * * *',172800,'/api/public/cron/build-memory',true,true,200,2.0),
    ('day_rollover','Day Rollover Sweep','Sweep stale planner items at day boundary.','Frontal Lobe','Keeps history clean.','active','low',2,'15 * * * *',7200,'/api/public/cron/day-rollover',true,false,0,0.0),
    ('drive_inbox_ocr','Google Drive Inbox OCR','Poll Drive + OCR new docs.','Working Memory','Effortless paper capture.','active','low',2,'*/15 * * * *',3600,'/api/public/cron/drive-poll',true,false,0,0.0),
    ('health_monitoring_hr','Heart-Rate Stream Heartbeat','Verify Apple HR samples are arriving (24/7).','Thalamus','HR silence usually means the watch is off the wrist.','active','medium',2,'*/2 * * * *',1200,'/api/public/cron/health-monitor',true,false,0,0.0),
    ('health_monitoring_spo2','SpO2 Stream Heartbeat','Verify SpO2 samples are arriving during waking hours.','Thalamus','SpO2 needs stillness.','active','low',1,'0 */1 * * *',21600,'/api/public/cron/health-monitor-spo2',true,false,0,0.0),
    ('health_monitoring_sleep','Sleep Stream Heartbeat','Verify a sleep session arrived for last night.','Thalamus','No sleep data overnight usually means the watch was off the wrist.','active','low',1,'0 11 * * *',129600,'/api/public/cron/health-monitor-sleep',true,false,0,0.0),
    ('real_world_escalation','Real-World Escalation SMS','SMS Super-Admin on unack''d crit alerts.','System','Bridge digital→physical.','active','critical',0,'* * * * *',180,'/api/public/cron/escalate-unack',true,false,0,0.0),
    ('direct_kid_ui','Direct Kid-UI Interaction','Push due nudges to Kid UI.','Frontal Lobe','Co-regulation in the moment.','active','medium',1,'*/15 * * * *',1800,'/api/public/cron/kid-ui-nudges',true,false,0,0.0),
    ('executive_scaffolding','Executive Scaffolding','Auto-break complex tasks before they overwhelm.','Frontal Lobe','Compensates for working-memory load.','active','medium',1,'*/15 * * * *',1800,'/api/public/cron/executive-scaffold',true,false,0,0.0),
    ('sensory_protection','Sensory / Contextual Protection','Predict overload from biometrics + location.','Thalamus','Prevent meltdowns before they start.','active','medium',1,'*/15 * * * *',1800,'/api/public/cron/sensory-protection',true,false,0,0.0),
    ('linguistic_mirror','Linguistic Mirror (DB trigger)','Mirror calmer phrasing back to the kid. Event-triggered, zero token cost.','Frontal Lobe','Reduces expressive load during stress.','active','low',2,NULL,300,'/api/public/cron/linguistic-mirror',true,false,0,0.0),
    ('counterfactual_review','Counterfactual Day Review','Weekly retro: what would have helped Elija this week?','Frontal Lobe','Learn instead of react.','active','low',2,'15 23 * * 0',604800,'/api/public/cron/counterfactual-review',true,true,100,1.0),
    ('memory_fetching','Context-Aware Memory Fetching','Just-in-time retrieval of past context for the AI brains.','Working Memory','Bear remembers without being told.','active','low',2,NULL,NULL,NULL,true,false,0,0.0),
    ('adaptive_replanning','Adaptive Re-planning','Watch live HR/SpO2 + alerts and propose calmer next steps.','Frontal Lobe','Reacts to reality.','active','medium',1,'0 * * * *',7200,'/api/public/cron/adaptive-replanning',true,false,0,0.0),
    ('agent_rca','Self-Healing Brain (RCA)','Deterministic failure classifier + optional LLM explainer.','System','Diagnose before waking the human.','meta','medium',2,'*/15 * * * *',1800,'/api/public/cron/agent-rca',true,false,0,0.0),
    ('watchdog','Watchdog (meta)','Detects missed schedules and failures.','System','100% observability.','meta','critical',0,'* * * * *',180,'/api/public/cron/watchdog',true,false,0,0.0),
    ('watchdog_canary_sql','Watchdog Canary (SQL)','Independent SQL heartbeat.','System','Two execution paths.','meta','critical',0,'* * * * *',180,NULL,true,false,0,0.0),
    ('sleep_circadian_guardian','Sleep & Circadian Guardian','Watch nightly sleep totals and bedtime drift.','Hypothalamus','If rhythm slips, soften the morning.','active','medium',2,'*/15 * * * *',1800,'/api/public/cron/sleep-guardian',true,false,0,0.0),
    ('social_graph_memory','Social Graph Memory','Deterministic name extraction nightly + weekly LLM enrichment.','Working Memory','Support the supporters.','active','low',2,'30 23 * * 0',604800,'/api/public/cron/social-graph-memory',true,true,100,1.0),
    ('special_interest_infusion','Special Interest Infusion','Inject special interests.','Frontal Lobe','Wall→doorway.','roadmap','low',0,NULL,NULL,NULL,false,false,0,0.0),
    ('trusted_human_failover','Trusted-Human Failover','Escalate to second adult.','System','No single point of human failure.','roadmap','critical',0,NULL,NULL,NULL,false,false,0,0.0)
  ) AS g(slug, title, description, brain_region, why_it_matters,
         category, severity_on_fail, max_retries, schedule_cron,
         expected_max_gap_seconds, owner_route, enabled,
         is_llm, monthly_budget_cents, estimated_monthly_cost_eur)
  ON CONFLICT (family_id, slug) DO NOTHING;
  RETURN NEW;
END;
$function$;

-- 4. memory_sync_state — high-water mark per family × source
CREATE TABLE IF NOT EXISTS public.memory_sync_state (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  source_type text NOT NULL,
  last_synced_at timestamptz NOT NULL DEFAULT 'epoch',
  last_synced_id uuid,
  rows_embedded_total bigint NOT NULL DEFAULT 0,
  rows_skipped_total bigint NOT NULL DEFAULT 0,
  last_run_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, source_type),
  CHECK (source_type IN ('day_index','logbook','document','family_event','health_observation'))
);

GRANT SELECT ON public.memory_sync_state TO authenticated;
GRANT ALL    ON public.memory_sync_state TO service_role;
ALTER TABLE public.memory_sync_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can read sync state"
  ON public.memory_sync_state
  FOR SELECT TO authenticated
  USING (is_family_member(family_id));

CREATE TRIGGER trg_memory_sync_state_touch
  BEFORE UPDATE ON public.memory_sync_state
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Per-source indexes for cheap delta scans.
CREATE INDEX IF NOT EXISTS day_index_family_updated_idx
  ON public.day_index (family_id, updated_at, id);
CREATE INDEX IF NOT EXISTS daily_logbook_family_updated_idx
  ON public.daily_logbook_entries (family_id, updated_at, id) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS documents_registry_family_updated_idx
  ON public.documents_registry (family_id, updated_at, id) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS family_events_family_occurred_idx
  ON public.family_events (family_id, occurred_at, id);
CREATE INDEX IF NOT EXISTS health_observations_family_updated_idx
  ON public.health_observations (family_id, updated_at, id) WHERE is_deleted = false;

-- 5. Seed sync cursors at now() for existing families × sources
INSERT INTO public.memory_sync_state (family_id, source_type, last_synced_at, last_synced_id)
SELECT f.id, s.source_type, now(), NULL
FROM public.families f
CROSS JOIN (VALUES
  ('day_index'),('logbook'),('document'),('family_event'),('health_observation')
) AS s(source_type)
WHERE f.is_deleted = false
ON CONFLICT (family_id, source_type) DO NOTHING;

-- 6. Linguistic Mirror — DB trigger replaces the per-minute cron
CREATE OR REPLACE FUNCTION public._trg_linguistic_mirror()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_body text;
  v_message text;
  v_recent int;
BEGIN
  IF NEW.sender_type IS DISTINCT FROM 'kid' THEN RETURN NEW; END IF;
  v_body := COALESCE(NEW.body, '');
  IF length(v_body) = 0 THEN RETURN NEW; END IF;

  IF NOT (
       v_body ~ '!{2,}'
    OR v_body ~* '\m(hate|stupid|never|always|can''?t|won''?t)\M'
    OR v_body ~ '[A-Z]{4,}'
  ) THEN
    RETURN NEW;
  END IF;

  SELECT count(*) INTO v_recent
  FROM public.kid_ui_nudges
  WHERE family_id = NEW.family_id
    AND payload @> jsonb_build_object('kind','linguistic_mirror')
    AND scheduled_for > now() - interval '15 minutes';
  IF v_recent > 0 THEN RETURN NEW; END IF;

  v_message := CASE
    WHEN v_body ~* '\mhate\M'                    THEN 'It sounds like something feels really unfair right now. I''m here.'
    WHEN v_body ~* '\m(can''?t|cant)\M'          THEN 'This feels too big in this moment. Let''s take it one tiny step.'
    WHEN v_body ~ '[A-Z]{4,}'                    THEN 'I hear you — that was loud and clear. What part feels worst?'
    ELSE 'I noticed that landed hard. Want to slow down for a sec together?'
  END;

  INSERT INTO public.kid_ui_nudges (family_id, scheduled_for, payload)
  VALUES (
    NEW.family_id,
    now(),
    jsonb_build_object(
      'kind','linguistic_mirror',
      'source_message_id', NEW.id,
      'message', v_message
    )
  );

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_linguistic_mirror ON public.unified_messages;
CREATE TRIGGER trg_linguistic_mirror
  AFTER INSERT ON public.unified_messages
  FOR EACH ROW EXECUTE FUNCTION public._trg_linguistic_mirror();
