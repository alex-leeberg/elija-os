-- Phase 9.7: Brain rules & thresholds (transparency)
ALTER TABLE public.family_settings
  ADD COLUMN IF NOT EXISTS brain_rules jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Helper: read a brain rule with sensible defaults
CREATE OR REPLACE FUNCTION public.brain_rule_numeric(p_family_id uuid, p_key text, p_default numeric)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (NULLIF(brain_rules->>p_key, ''))::numeric,
    p_default
  )
  FROM public.family_settings
  WHERE family_id = p_family_id AND is_deleted = false
  LIMIT 1;
$$;

-- Update wake-up to read throttle dynamically
CREATE OR REPLACE FUNCTION public._wake_agent_event(
  p_family_id uuid,
  p_event_type text,
  p_payload jsonb
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_recent int;
  v_throttle_min numeric;
  v_cfg public.agent_runtime_config%ROWTYPE;
BEGIN
  IF p_family_id IS NULL THEN RETURN; END IF;

  v_throttle_min := COALESCE(
    public.brain_rule_numeric(p_family_id, 'eventThrottleMinutes', 2),
    2
  );

  SELECT count(*) INTO v_recent
  FROM public.agent_thoughts
  WHERE family_id = p_family_id
    AND trigger = 'event'
    AND event_type = p_event_type
    AND occurred_at > now() - make_interval(mins => v_throttle_min::int);
  IF v_recent > 0 THEN RETURN; END IF;

  SELECT * INTO v_cfg FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1;
  IF v_cfg.id IS NULL OR v_cfg.cron_secret IS NULL OR v_cfg.think_url IS NULL THEN
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := v_cfg.think_url,
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-cron-secret', v_cfg.cron_secret
    ),
    body := jsonb_build_object(
      'familyId', p_family_id,
      'trigger','event',
      'eventType', p_event_type,
      'eventPayload', p_payload
    )
  );
EXCEPTION WHEN OTHERS THEN
  RETURN;
END;
$$;

-- Health anomaly trigger: dynamic HR + SpO2 thresholds
CREATE OR REPLACE FUNCTION public._trg_health_anomaly() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_key text;
  v_hr_high numeric;
  v_hr_low numeric;
  v_spo2_low numeric;
BEGIN
  SELECT key INTO v_key FROM public.health_metric_types WHERE id = NEW.metric_type_id;
  v_hr_high := COALESCE(public.brain_rule_numeric(NEW.family_id, 'hrHighBpm', 140), 140);
  v_hr_low  := COALESCE(public.brain_rule_numeric(NEW.family_id, 'hrLowBpm', 50), 50);
  v_spo2_low := COALESCE(public.brain_rule_numeric(NEW.family_id, 'spo2LowPct', 92), 92);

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
  RETURN NEW;
END;
$$;

-- Logbook anomaly trigger: dynamic mood threshold
CREATE OR REPLACE FUNCTION public._trg_logbook_anomaly() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_mood_low numeric;
BEGIN
  v_mood_low := COALESCE(public.brain_rule_numeric(NEW.family_id, 'moodLowThreshold', 2), 2);
  IF NEW.mood_rating IS NOT NULL AND NEW.mood_rating <= v_mood_low THEN
    PERFORM public._wake_agent_event(
      NEW.family_id, 'logbook_low_mood',
      jsonb_build_object('entry_id', NEW.id, 'mood_rating', NEW.mood_rating, 'threshold', v_mood_low)
    );
  END IF;
  RETURN NEW;
END;
$$;