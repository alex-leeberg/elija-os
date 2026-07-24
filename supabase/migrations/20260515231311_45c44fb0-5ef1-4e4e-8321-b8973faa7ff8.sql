-- 1) Seed Respiratory Rate metric type
INSERT INTO public.health_metric_types (key, label, unit, is_deleted)
VALUES ('respiratory_rate', 'Respiratory Rate', 'rpm', false)
ON CONFLICT (key) DO NOTHING;

-- 2) Replace _trg_health_anomaly with compound-event support
CREATE OR REPLACE FUNCTION public._trg_health_anomaly()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_key text;
  v_hr_high numeric;
  v_hr_low numeric;
  v_spo2_low numeric;
  v_panic_window_min numeric;
  v_compound_hits int;
BEGIN
  SELECT key INTO v_key FROM public.health_metric_types WHERE id = NEW.metric_type_id;
  v_hr_high := COALESCE(public.brain_rule_numeric(NEW.family_id, 'hrHighBpm', 140), 140);
  v_hr_low  := COALESCE(public.brain_rule_numeric(NEW.family_id, 'hrLowBpm', 50), 50);
  v_spo2_low := COALESCE(public.brain_rule_numeric(NEW.family_id, 'spo2LowPct', 92), 92);
  v_panic_window_min := COALESCE(public.brain_rule_numeric(NEW.family_id, 'panicWindowMinutes', 2), 2);

  IF v_key = 'heart_rate' AND NEW.value_numeric IS NOT NULL THEN
    IF NEW.value_numeric > v_hr_high THEN
      PERFORM public._wake_agent_event(
        NEW.family_id, 'health_high_hr',
        jsonb_build_object('observation_id', NEW.id, 'bpm', NEW.value_numeric, 'threshold', v_hr_high)
      );
    ELSIF NEW.value_numeric < v_hr_low THEN
      PERFORM public._wake_agent_event(
        NEW.family_id, 'health_low_hr',
        jsonb_build_object('observation_id', NEW.id, 'bpm', NEW.value_numeric, 'threshold', v_hr_low)
      );
    END IF;
  ELSIF v_key = 'spo2' AND NEW.value_numeric IS NOT NULL AND NEW.value_numeric < v_spo2_low THEN
    PERFORM public._wake_agent_event(
      NEW.family_id, 'health_low_spo2',
      jsonb_build_object('observation_id', NEW.id, 'spo2', NEW.value_numeric, 'threshold', v_spo2_low)
    );
  END IF;

  -- Compound check: if THIS row is either an HR spike OR a low SpO2,
  -- look for the OTHER metric breaching its threshold within the panic window.
  IF v_key IN ('heart_rate','spo2') AND NEW.value_numeric IS NOT NULL THEN
    SELECT COUNT(DISTINCT t.key) INTO v_compound_hits
    FROM public.health_observations ho
    JOIN public.health_metric_types t ON t.id = ho.metric_type_id
    WHERE ho.family_id = NEW.family_id
      AND ho.is_deleted = false
      AND ho.observed_at >= NEW.observed_at - make_interval(mins => v_panic_window_min::int)
      AND ho.observed_at <= NEW.observed_at + make_interval(mins => v_panic_window_min::int)
      AND (
        (t.key = 'heart_rate' AND ho.value_numeric > v_hr_high)
        OR (t.key = 'spo2' AND ho.value_numeric < v_spo2_low)
      );

    IF v_compound_hits >= 2 THEN
      PERFORM public._wake_agent_event(
        NEW.family_id, 'health_panic_compound',
        jsonb_build_object(
          'observation_id', NEW.id,
          'trigger_metric', v_key,
          'window_minutes', v_panic_window_min
        )
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;