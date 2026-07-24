
-- W1: Drop duplicate legacy weekly backup crons (kept the canonical `backup-*-weekly` pair).
DO $$
BEGIN
  PERFORM cron.unschedule('medo-backup-db-weekly');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  PERFORM cron.unschedule('medo-backup-storage-weekly');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- W3: Future-proof family seeding — add `backup_db_freshness` to the goal seed trigger.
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
    ('backup_db_freshness','System Resilience — Backup Freshness Canary','Every 6h, verify a backup_db success landed in the last 25h. Kills the silent 13-day backup failure mode.','System','Independent canary that alerts even if backup_db itself is silently dead.','active','critical',0,'0 */6 * * *',90000,'/api/public/cron/backup-db-freshness',true),
    ('backup_storage','System Resilience — Storage Mirror','Weekly storage mirror.','System','Disaster recovery insurance for files.','active','medium',2,'30 3 * * 0',691200,'/api/public/cron/backup-storage',true),
    ('memory_consolidation','Nightly Memory Consolidation','Embed yesterday''s data.','Working Memory','Without consolidation the AI forgets overnight.','active','medium',2,'30 2 * * *',172800,'/api/public/cron/build-memory',true),
    ('day_rollover','Day Rollover Sweep','Sweep stale planner items at day boundary.','Frontal Lobe','Keeps history clean.','active','low',2,'15 * * * *',7200,'/api/public/cron/day-rollover',true),
    ('drive_inbox_ocr','Google Drive Inbox OCR','Poll Drive + OCR new docs.','Working Memory','Effortless paper capture.','active','low',2,'*/15 * * * *',3600,'/api/public/cron/drive-poll',true),
    ('health_monitoring_hr','Heart-Rate Stream Heartbeat','Verify Apple HR samples are arriving (24/7).','Thalamus','HR silence usually means the watch is off the wrist or HAE is broken.','active','medium',2,'*/2 * * * *',1200,'/api/public/cron/health-monitor',true),
    ('health_monitoring_spo2','SpO2 Stream Heartbeat','Verify SpO2 samples are arriving during waking hours.','Thalamus','SpO2 needs stillness; a 6h daytime gap means the watch is not measuring.','active','low',1,'0 */1 * * *',21600,'/api/public/cron/health-monitor-spo2',true),
    ('health_monitoring_sleep','Sleep Stream Heartbeat','Verify a sleep session arrived for last night.','Thalamus','No sleep data overnight usually means the watch was off the wrist or charging.','active','low',1,'0 11 * * *',129600,'/api/public/cron/health-monitor-sleep',true),
    ('real_world_escalation','Real-World Escalation SMS','SMS Super-Admin on unack''d crit alerts.','System','Bridge digital→physical.','active','critical',0,'* * * * *',180,'/api/public/cron/escalate-unack',true),
    ('direct_kid_ui','Direct Kid-UI Interaction','Push due nudges to Kid UI realtime.','Frontal Lobe','Co-regulation in the moment.','active','medium',1,'* * * * *',300,'/api/public/cron/kid-ui-nudges',true),
    ('executive_scaffolding','Executive Scaffolding','Auto-break complex tasks before they overwhelm.','Frontal Lobe','Compensates for working-memory load.','active','medium',1,'*/5 * * * *',900,'/api/public/cron/executive-scaffold',true),
    ('sensory_protection','Sensory / Contextual Protection','Predict overload from biometrics + location.','Thalamus','Prevent meltdowns before they start.','active','medium',1,'*/3 * * * *',600,'/api/public/cron/sensory-protection',true),
    ('linguistic_mirror','Linguistic Mirror','Mirror calmer phrasing back to the kid.','Frontal Lobe','Reduces expressive load during stress.','active','low',2,'* * * * *',300,'/api/public/cron/linguistic-mirror',true),
    ('counterfactual_review','Counterfactual Day Review','Nightly retro: what would have helped Elija today?','Frontal Lobe','Learn instead of react — turns yesterday into wisdom for tomorrow.','active','low',2,'15 23 * * *',129600,'/api/public/cron/counterfactual-review',true),
    ('memory_fetching','Context-Aware Memory Fetching','Just-in-time retrieval of past context for the AI brains.','Working Memory','Bear and the planner brain remember without being told.','roadmap','low',2,NULL,NULL,NULL,false),
    ('adaptive_replanning','Adaptive Re-planning','Watch live HR/SpO2 + alerts and propose calmer next steps.','Frontal Lobe','Reacts to reality without overriding what humans set.','active','medium',1,'*/10 * * * *',1800,'/api/public/cron/adaptive-replanning',true),
    ('agent_rca','Self-Healing Brain (RCA)','Autonomous root-cause + safe remediation.','System','Diagnose before waking the human.','meta','medium',2,'*/2 * * * *',300,'/api/public/cron/agent-rca',true),
    ('watchdog','Watchdog (meta)','Detects missed schedules and failures.','System','100% observability.','meta','critical',0,'* * * * *',180,'/api/public/cron/watchdog',true),
    ('watchdog_canary_sql','Watchdog Canary (SQL)','Independent SQL heartbeat.','System','Two execution paths.','meta','critical',0,'* * * * *',180,NULL,true),
    ('sleep_circadian_guardian','Sleep & Circadian Guardian','Watch nightly sleep totals and bedtime drift; gently shift the next morning if the rhythm slipped.','Hypothalamus','If the rhythm slips, the bear softens the morning instead of forcing it.','active','medium',2,'*/15 * * * *',1800,'/api/public/cron/sleep-guardian',true),
    ('social_graph_memory','Social Graph Memory','Each night, learn who Elija saw and how it went — so the bear remembers people, not just events.','Working Memory','Support the supporters: the bear knows who lifts Elija up and who drains him.','active','low',2,'30 23 * * *',129600,'/api/public/cron/social-graph-memory',true),
    ('special_interest_infusion','Special Interest Infusion','Inject special interests.','Frontal Lobe','Wall→doorway.','roadmap','low',0,NULL,NULL,NULL,false),
    ('trusted_human_failover','Trusted-Human Failover','Escalate to second adult.','System','No single point of human failure.','roadmap','critical',0,NULL,NULL,NULL,false)
  ) AS g(slug, title, description, brain_region, why_it_matters,
         category, severity_on_fail, max_retries, schedule_cron,
         expected_max_gap_seconds, owner_route, enabled)
  ON CONFLICT (family_id, slug) DO NOTHING;
  RETURN NEW;
END;
$function$;
