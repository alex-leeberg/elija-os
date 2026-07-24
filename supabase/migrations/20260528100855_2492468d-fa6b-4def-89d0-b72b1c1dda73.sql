CREATE OR REPLACE FUNCTION public.purge_health_raw()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_count integer;
BEGIN
  -- Phase 1.3 Hotfix: only purge high-frequency streaming biometrics.
  -- Slow-cadence clinical/medical observations (weight, height,
  -- head_circumference, glucose, sleep_score, bowel_movement, and any
  -- future lab metrics) are permanent medical records and MUST NOT be
  -- purged from the raw table. They are the source of truth for the
  -- timeline chips even when daily rollups are missing.
  WITH d AS (
    DELETE FROM public.health_observations h
    USING public.health_metric_types t
    WHERE h.metric_type_id = t.id
      AND t.key IN ('heart_rate', 'spo2', 'hrv', 'sleep_phase', 'respiratory_rate')
      AND h.observed_at < now() - interval '48 hours'
    RETURNING 1
  )
  SELECT count(*) INTO v_count FROM d;
  RETURN v_count;
END;
$function$;