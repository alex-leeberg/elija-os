UPDATE public.agent_goals
SET schedule_cron = '*/15 * * * *'
WHERE slug = 'agent_rca' AND is_deleted = false;

CREATE UNIQUE INDEX IF NOT EXISTS agent_goals_family_slug_idx
  ON public.agent_goals (family_id, slug)
  WHERE is_deleted = false;