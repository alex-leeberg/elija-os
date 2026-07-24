UPDATE public.agent_goals
SET expected_max_gap_seconds = 14400,
    updated_at = now()
WHERE slug IN ('stale_metric_nudges', 'missed_pulse_escalation')
  AND is_deleted = false;