INSERT INTO public.health_metric_types (key, label, unit, metadata)
VALUES ('hrv', 'Heart Rate Variability', 'ms', '{"source": "apple_health", "lower_is_worse": true}'::jsonb)
ON CONFLICT (key) DO UPDATE SET unit = EXCLUDED.unit, label = EXCLUDED.label;

UPDATE public.health_metric_types
SET unit = COALESCE(NULLIF(unit, ''), 'score')
WHERE key = 'sleep_score';