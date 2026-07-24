CREATE TYPE public.agent_rca_action AS ENUM (
  'retry_now',
  'disable_goal',
  'escalate_to_po',
  'no_action'
);

CREATE TABLE public.agent_rca_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  goal_id UUID NOT NULL,
  alert_id UUID NOT NULL,
  hypothesis TEXT NOT NULL DEFAULT '',
  attempted_action public.agent_rca_action NOT NULL DEFAULT 'no_action',
  outcome TEXT NOT NULL DEFAULT '',
  model TEXT,
  raw_response JSONB,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_agent_rca_attempts_alert ON public.agent_rca_attempts(alert_id, attempted_at DESC);
CREATE INDEX idx_agent_rca_attempts_goal ON public.agent_rca_attempts(goal_id, attempted_at DESC);
CREATE INDEX idx_agent_rca_attempts_family ON public.agent_rca_attempts(family_id, attempted_at DESC);

ALTER TABLE public.agent_rca_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family managers read RCA attempts"
ON public.agent_rca_attempts
FOR SELECT
USING (public.can_manage_family(family_id));

INSERT INTO public.agent_goals (
  family_id, slug, title, category, severity_on_fail,
  schedule_cron, expected_max_gap_seconds, max_retries, owner_route, enabled
)
SELECT
  family_id, 'agent_rca', 'RCA & self-healing brain', 'meta', 'medium',
  '*/2 * * * *', 600, 3, '/api/public/cron/agent-rca', true
FROM (SELECT DISTINCT family_id FROM public.agent_goals) f
ON CONFLICT (family_id, slug) DO NOTHING;

SELECT cron.schedule(
  'medo-agent-rca',
  '*/2 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app/api/public/cron/agent-rca',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsdGp3bXR3d25qcWxrdGtxaGl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTI1MTEsImV4cCI6MjA5Mjk4ODUxMX0.s9KAOSG3XI4CsmQXfitOQV4-QBmcEjEsmlMEX6xv16M'
    ),
    body := '{}'::jsonb
  ) AS request_id;
  $$
);
