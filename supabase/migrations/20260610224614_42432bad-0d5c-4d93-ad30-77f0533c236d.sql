UPDATE public.agent_goals
SET schedule_cron = '0 2 * * 0',
    updated_at = now()
WHERE slug = 'brain_rule_learner';