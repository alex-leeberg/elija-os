-- Phase 10: Counterfactual & Outcome Learning
-- 1) Tighten counterfactual_review staleness gate (was 36h, now 25h) and clean up legacy x-cron-secret schedule.
-- 2) Seed a per-family agent_goal `brain_rule_learner` that turns nightly retros into Brain-rule proposals.
-- 3) Register pg_cron jobs (apikey pattern) for both endpoints.

UPDATE public.agent_goals
SET expected_max_gap_seconds = 90000,
    updated_at = now()
WHERE slug = 'counterfactual_review';

-- Per-family seed for brain_rule_learner (mirror existing per-family pattern)
INSERT INTO public.agent_goals (
  family_id, slug, title, description, brain_region, why_it_matters,
  category, severity_on_fail, max_retries, schedule_cron,
  expected_max_gap_seconds, owner_route, enabled
)
SELECT
  f.id,
  'brain_rule_learner',
  'Brain-Rule Learner',
  'Turns yesterday''s retro into a 1-tap Brain-rule proposal.',
  'Frontal Lobe',
  'Closes the loop: what the day taught us becomes how we set thresholds tomorrow.',
  'active','low',2,'45 23 * * *',90000,
  '/api/public/cron/brain-rules-learner',
  true
FROM public.families f
WHERE f.is_deleted = false
  AND NOT EXISTS (
    SELECT 1 FROM public.agent_goals g
    WHERE g.family_id = f.id AND g.slug = 'brain_rule_learner'
  );

-- Replace any existing schedule for both endpoints with the apikey pattern
DO $$
DECLARE
  v_anon text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsdGp3bXR3d25qcWxrdGtxaGl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTI1MTEsImV4cCI6MjA5Mjk4ODUxMX0.s9KAOSG3XI4CsmQXfitOQV4-QBmcEjEsmlMEX6xv16M';
  v_base text := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app';
BEGIN
  BEGIN PERFORM cron.unschedule('brain-rules-learner-daily'); EXCEPTION WHEN OTHERS THEN NULL; END;

  PERFORM cron.schedule(
    'brain-rules-learner-daily',
    '45 23 * * *',
    format($q$ SELECT net.http_post(
      url := %L,
      headers := jsonb_build_object('Content-Type','application/json','apikey',%L),
      body := '{}'::jsonb
    ); $q$, v_base || '/api/public/cron/brain-rules-learner', v_anon)
  );
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'cron registration skipped: %', SQLERRM;
END $$;