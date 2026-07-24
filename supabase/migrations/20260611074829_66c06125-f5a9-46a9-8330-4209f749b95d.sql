-- 1. Backfill families.created_by for the dev test family so the dev-bypass
--    user is recognised as super-admin (deriveSuperAdmin checks created_by).
UPDATE public.families f
SET created_by = c.user_id, updated_by = c.user_id
FROM public.dev_test_credentials c
WHERE f.id = '00000000-dead-beef-0000-000000000001'
  AND f.created_by IS NULL;

-- 2. English delegation copy for the Brain Board cards.
ALTER TABLE public.agent_goals
  ADD COLUMN IF NOT EXISTS why_it_matters_en text;

-- 3. Seed first-person psychological delegation copy in EN.
UPDATE public.agent_goals SET why_it_matters_en = v.en
FROM (VALUES
  ('offline_snapshot_freshness','I keep a fresh local snapshot so the iPad still works during a network drop.'),
  ('adaptive_replanning',       'I react to what really happened today without overriding what you set on purpose.'),
  ('brain_rule_learner',        'I turn what today taught us into smarter thresholds for tomorrow.'),
  ('counterfactual_review',     'I learn from yesterday instead of just reacting — turning hindsight into wisdom.'),
  ('custom_reminders',          'I make sure every reminder you scheduled actually fires, on time, every time.'),
  ('day_rollover',              'I close yesterday cleanly so nothing wrong carries forward into today.'),
  ('direct_kid_ui',             'I take over in the moment Elija needs co-regulation, no parent in the loop.'),
  ('executive_scaffolding',     'I break large tasks into tiny steps so working memory does not have to.'),
  ('holiday_sync',              'I keep an offline source of truth for school holidays so day-tagging stays correct.'),
  ('linguistic_mirror',         'I lift the expressive-language load off Elija when he is under stress.'),
  ('proactive_planning_horizon','I plan ahead so parents do not face daily decision fatigue.'),
  ('proactive_planning_prep',   'I surface risk windows early — before they hit the day.'),
  ('special_interest_infusion', 'I take responsibility for turning a wall into a doorway via Elija''s interests.'),
  ('sleep_circadian_guardian',  'I notice when the rhythm slips and soften the morning instead of forcing it.'),
  ('agent_rca',                 'I diagnose failures before they reach a human — root cause first, alerts second.'),
  ('backup_db',                 'I take responsibility for disaster-recovery insurance on the database.'),
  ('backup_db_freshness',       'I watch the watchdog: a silently stuck backup is impossible on my shift.'),
  ('backup_storage',            'I take responsibility for disaster-recovery insurance on uploaded files.'),
  ('real_world_escalation',     'I bridge the digital→physical gap fast when Elija needs a human now.'),
  ('trusted_human_failover',    'I make sure there is never a single point of human failure.'),
  ('watchdog',                  'I guarantee 100% observability — silence on this system is impossible.'),
  ('watchdog_canary_sql',       'I run a second execution path so a dead Worker cannot hide a real outage.'),
  ('health_monitoring',         'I catch dysregulation in the body before Elija can put it into words.'),
  ('health_monitoring_hr',      'I notice when the watch is off the wrist or HealthKit is broken — silence is a signal.'),
  ('health_monitoring_sleep',   'I notice when overnight sleep data is missing — usually the watch was off or charging.'),
  ('health_monitoring_spo2',    'I notice a 6h SpO2 gap during the day — the watch is not measuring.'),
  ('sensory_protection',        'I prevent meltdowns before the cascade even starts.'),
  ('daily_data_harvesting',     'I collect a daily baseline so Medo is never blind to drift.'),
  ('drive_inbox_ocr',           'I take effortless capture of every paper memory off your plate.'),
  ('memory_consolidation',      'I consolidate context overnight so the AI does not forget who Elija is.'),
  ('memory_fetching',           'I make sure the bear and the planner brain remember without being told twice.'),
  ('social_graph_memory',       'I support the supporters: I track who lifts Elija up and who drains him.'),
  ('missed_pulse_escalation',   'I escalate when the regular pulse goes quiet — silence is a real signal.'),
  ('stale_metric_nudges',       'I nudge gently when a metric you care about has gone stale.')
) AS v(slug, en)
WHERE public.agent_goals.slug = v.slug
  AND public.agent_goals.why_it_matters_en IS NULL;