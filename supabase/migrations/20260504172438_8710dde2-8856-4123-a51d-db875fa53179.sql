-- 1. Per-family Apple Health ingest token
ALTER TABLE public.family_settings
  ADD COLUMN IF NOT EXISTS apple_health_token text,
  ADD COLUMN IF NOT EXISTS apple_health_token_set_at timestamptz;

-- 2. Singleton-ish config holding the cron secret + think endpoint URL for triggers
CREATE TABLE IF NOT EXISTS public.agent_runtime_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cron_secret text NOT NULL,
  think_url text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

ALTER TABLE public.agent_runtime_config ENABLE ROW LEVEL SECURITY;

-- Only globally-flagged admins can see/manage. We use the existing user_roles
-- with role='admin' on ANY family for this; this table is a singleton config.
CREATE POLICY "Admins can read agent runtime config"
  ON public.agent_runtime_config FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'admin'::app_role AND ur.is_deleted = false
  ));

CREATE POLICY "Admins can insert agent runtime config"
  ON public.agent_runtime_config FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'admin'::app_role AND ur.is_deleted = false
  ));

CREATE POLICY "Admins can update agent runtime config"
  ON public.agent_runtime_config FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'admin'::app_role AND ur.is_deleted = false
  ));

-- 3. Wake-up function (SECURITY DEFINER) used by triggers.
-- Throttles per family + event_type via a recent agent_thoughts check.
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
  v_cfg public.agent_runtime_config%ROWTYPE;
BEGIN
  IF p_family_id IS NULL THEN RETURN; END IF;

  -- Anti-DDoS throttle: max one event-wakeup per (family,event_type) every 2min
  SELECT count(*) INTO v_recent
  FROM public.agent_thoughts
  WHERE family_id = p_family_id
    AND trigger = 'event'
    AND event_type = p_event_type
    AND occurred_at > now() - interval '2 minutes';
  IF v_recent > 0 THEN RETURN; END IF;

  SELECT * INTO v_cfg FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1;
  IF v_cfg.id IS NULL OR v_cfg.cron_secret IS NULL OR v_cfg.think_url IS NULL THEN
    RETURN; -- not configured yet, skip silently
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
  -- Never fail the original write because of the wake-up
  RETURN;
END;
$$;

-- 4. Triggers
-- 4a. health_observations: heart rate spike
CREATE OR REPLACE FUNCTION public._trg_health_anomaly() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_key text;
BEGIN
  SELECT key INTO v_key FROM public.health_metric_types WHERE id = NEW.metric_type_id;
  IF v_key = 'heart_rate' AND NEW.value_numeric IS NOT NULL AND NEW.value_numeric > 140 THEN
    PERFORM public._wake_agent_event(
      NEW.family_id,
      'health_high_hr',
      jsonb_build_object('observation_id', NEW.id, 'bpm', NEW.value_numeric, 'observed_at', NEW.observed_at)
    );
  ELSIF v_key = 'spo2' AND NEW.value_numeric IS NOT NULL AND NEW.value_numeric < 92 THEN
    PERFORM public._wake_agent_event(
      NEW.family_id,
      'health_low_spo2',
      jsonb_build_object('observation_id', NEW.id, 'spo2', NEW.value_numeric)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS health_anomaly_wake ON public.health_observations;
CREATE TRIGGER health_anomaly_wake
AFTER INSERT OR UPDATE OF value_numeric ON public.health_observations
FOR EACH ROW EXECUTE FUNCTION public._trg_health_anomaly();

-- 4b. daily_logbook_entries: low mood
CREATE OR REPLACE FUNCTION public._trg_logbook_anomaly() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.mood_rating IS NOT NULL AND NEW.mood_rating <= 2 THEN
    PERFORM public._wake_agent_event(
      NEW.family_id,
      'logbook_low_mood',
      jsonb_build_object('entry_id', NEW.id, 'mood_rating', NEW.mood_rating, 'entry_date', NEW.entry_date)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS logbook_anomaly_wake ON public.daily_logbook_entries;
CREATE TRIGGER logbook_anomaly_wake
AFTER INSERT OR UPDATE OF mood_rating ON public.daily_logbook_entries
FOR EACH ROW EXECUTE FUNCTION public._trg_logbook_anomaly();

-- 4c. family_events: meltdown / critical
CREATE OR REPLACE FUNCTION public._trg_family_event_anomaly() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.event_type = 'meltdown' OR NEW.severity IN ('critical','high') THEN
    PERFORM public._wake_agent_event(
      NEW.family_id,
      'family_event_' || NEW.event_type,
      jsonb_build_object(
        'event_id', NEW.id,
        'severity', NEW.severity,
        'source', NEW.source,
        'payload', NEW.payload,
        'occurred_at', NEW.occurred_at
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS family_event_anomaly_wake ON public.family_events;
CREATE TRIGGER family_event_anomaly_wake
AFTER INSERT ON public.family_events
FOR EACH ROW EXECUTE FUNCTION public._trg_family_event_anomaly();
