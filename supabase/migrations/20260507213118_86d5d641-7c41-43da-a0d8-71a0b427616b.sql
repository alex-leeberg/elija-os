
-- 1. Activity FKs on health_observations
ALTER TABLE public.health_observations
  ADD COLUMN IF NOT EXISTS planner_item_id      uuid REFERENCES public.planner_items(id)      ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS planned_day_item_id  uuid REFERENCES public.planned_day_items(id)  ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_health_obs_planner_item
  ON public.health_observations(planner_item_id) WHERE planner_item_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_health_obs_family_time_active
  ON public.health_observations(family_id, observed_at DESC) WHERE is_deleted = false;

-- 2. Rollup tables
CREATE TABLE IF NOT EXISTS public.health_observations_minute (
  family_id      uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  metric_type_id uuid NOT NULL REFERENCES public.health_metric_types(id) ON DELETE CASCADE,
  bucket_minute  timestamptz NOT NULL,
  avg_value      numeric,
  min_value      numeric,
  max_value      numeric,
  sample_count   integer NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (family_id, metric_type_id, bucket_minute)
);
CREATE INDEX IF NOT EXISTS idx_health_obs_minute_family_time
  ON public.health_observations_minute(family_id, bucket_minute DESC);

CREATE TABLE IF NOT EXISTS public.health_observations_daily (
  family_id      uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  metric_type_id uuid NOT NULL REFERENCES public.health_metric_types(id) ON DELETE CASCADE,
  day            date NOT NULL,
  avg_value      numeric,
  min_value      numeric,
  max_value      numeric,
  p95_value      numeric,
  spike_count    integer NOT NULL DEFAULT 0,
  sample_count   integer NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (family_id, metric_type_id, day)
);

CREATE TABLE IF NOT EXISTS public.activity_biometric_summary (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id              uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  activity_concept_id    uuid REFERENCES public.activity_concepts(id) ON DELETE SET NULL,
  planner_item_id        uuid REFERENCES public.planner_items(id) ON DELETE SET NULL,
  planned_day_item_id    uuid REFERENCES public.planned_day_items(id) ON DELETE SET NULL,
  occurred_on            date NOT NULL,
  hr_avg                 numeric,
  hr_max                 numeric,
  hr_baseline_delta      numeric,
  spike_count            integer NOT NULL DEFAULT 0,
  stress_score           numeric,
  duration_seconds       integer,
  sample_count           integer NOT NULL DEFAULT 0,
  created_at             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_abs_family_concept
  ON public.activity_biometric_summary(family_id, activity_concept_id, occurred_on DESC);
CREATE INDEX IF NOT EXISTS idx_abs_family_planner
  ON public.activity_biometric_summary(family_id, planner_item_id);

-- 3. RLS
ALTER TABLE public.health_observations_minute  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_observations_daily   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_biometric_summary  ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members read minute"  ON public.health_observations_minute;
DROP POLICY IF EXISTS "managers write minute" ON public.health_observations_minute;
DROP POLICY IF EXISTS "members read daily"   ON public.health_observations_daily;
DROP POLICY IF EXISTS "managers write daily" ON public.health_observations_daily;
DROP POLICY IF EXISTS "members read abs"     ON public.activity_biometric_summary;
DROP POLICY IF EXISTS "managers write abs"   ON public.activity_biometric_summary;

CREATE POLICY "members read minute"  ON public.health_observations_minute
  FOR SELECT TO authenticated USING (public.is_family_member(family_id));
CREATE POLICY "managers write minute" ON public.health_observations_minute
  FOR ALL TO authenticated USING (public.can_manage_family(family_id))
  WITH CHECK (public.can_manage_family(family_id));

CREATE POLICY "members read daily"   ON public.health_observations_daily
  FOR SELECT TO authenticated USING (public.is_family_member(family_id));
CREATE POLICY "managers write daily" ON public.health_observations_daily
  FOR ALL TO authenticated USING (public.can_manage_family(family_id))
  WITH CHECK (public.can_manage_family(family_id));

CREATE POLICY "members read abs"     ON public.activity_biometric_summary
  FOR SELECT TO authenticated USING (public.is_family_member(family_id));
CREATE POLICY "managers write abs"   ON public.activity_biometric_summary
  FOR ALL TO authenticated USING (public.can_manage_family(family_id))
  WITH CHECK (public.can_manage_family(family_id));

-- 4. Auto-stamp active planner_item_id on insert
CREATE OR REPLACE FUNCTION public._trg_health_stamp_active_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_planner_id uuid;
BEGIN
  IF NEW.planner_item_id IS NULL THEN
    SELECT id INTO v_planner_id
    FROM public.planner_items
    WHERE family_id = NEW.family_id
      AND is_deleted = false
      AND scheduled_for = (NEW.observed_at AT TIME ZONE 'UTC')::date
      AND (
        (status = 'active')
        OR (started_at IS NOT NULL AND completed_at IS NULL AND started_at <= NEW.observed_at)
      )
    ORDER BY
      CASE WHEN status = 'active' THEN 0 ELSE 1 END,
      started_at DESC NULLS LAST
    LIMIT 1;
    NEW.planner_item_id := v_planner_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS health_stamp_active_activity ON public.health_observations;
CREATE TRIGGER health_stamp_active_activity
  BEFORE INSERT ON public.health_observations
  FOR EACH ROW
  EXECUTE FUNCTION public._trg_health_stamp_active_activity();

-- 5. Rollup helpers
CREATE OR REPLACE FUNCTION public.rollup_health_minute()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_count integer;
BEGIN
  WITH src AS (
    SELECT
      family_id,
      metric_type_id,
      date_trunc('minute', observed_at) AS bucket_minute,
      AVG(value_numeric)::numeric AS avg_value,
      MIN(value_numeric)::numeric AS min_value,
      MAX(value_numeric)::numeric AS max_value,
      COUNT(*)::int AS sample_count
    FROM public.health_observations
    WHERE is_deleted = false
      AND value_numeric IS NOT NULL
      AND observed_at >= now() - interval '6 hours'
    GROUP BY 1,2,3
  ), upserted AS (
    INSERT INTO public.health_observations_minute
      (family_id, metric_type_id, bucket_minute, avg_value, min_value, max_value, sample_count)
    SELECT * FROM src
    ON CONFLICT (family_id, metric_type_id, bucket_minute) DO UPDATE
      SET avg_value=EXCLUDED.avg_value,
          min_value=EXCLUDED.min_value,
          max_value=EXCLUDED.max_value,
          sample_count=EXCLUDED.sample_count
    RETURNING 1
  )
  SELECT count(*) INTO v_count FROM upserted;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.purge_health_raw()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_count integer;
BEGIN
  WITH d AS (
    DELETE FROM public.health_observations
    WHERE observed_at < now() - interval '48 hours'
    RETURNING 1
  )
  SELECT count(*) INTO v_count FROM d;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.rollup_health_daily()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_count integer;
  v_hr_high numeric;
BEGIN
  -- Use a single global default for spike counting; per-family threshold still
  -- governs realtime alarms.
  v_hr_high := 140;

  WITH minute_src AS (
    SELECT
      family_id, metric_type_id,
      (bucket_minute AT TIME ZONE 'UTC')::date AS day,
      AVG(avg_value)::numeric AS avg_value,
      MIN(min_value)::numeric AS min_value,
      MAX(max_value)::numeric AS max_value,
      percentile_cont(0.95) WITHIN GROUP (ORDER BY max_value)::numeric AS p95_value,
      SUM(sample_count)::int AS sample_count,
      COUNT(*) FILTER (WHERE max_value > v_hr_high)::int AS spike_count
    FROM public.health_observations_minute
    WHERE bucket_minute >= now() - interval '2 days'
    GROUP BY 1,2,3
  ), upserted AS (
    INSERT INTO public.health_observations_daily
      (family_id, metric_type_id, day, avg_value, min_value, max_value, p95_value, spike_count, sample_count)
    SELECT * FROM minute_src
    ON CONFLICT (family_id, metric_type_id, day) DO UPDATE
      SET avg_value=EXCLUDED.avg_value,
          min_value=EXCLUDED.min_value,
          max_value=EXCLUDED.max_value,
          p95_value=EXCLUDED.p95_value,
          spike_count=EXCLUDED.spike_count,
          sample_count=EXCLUDED.sample_count
    RETURNING 1
  )
  SELECT count(*) INTO v_count FROM upserted;

  -- Purge minute rows older than 30 days
  DELETE FROM public.health_observations_minute
   WHERE bucket_minute < now() - interval '30 days';

  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.close_out_activity_biometrics()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_count integer;
BEGIN
  WITH completed AS (
    SELECT pi.id AS planner_item_id, pi.family_id, pi.activity_concept_id,
           pi.scheduled_for AS occurred_on,
           pi.started_at, pi.completed_at,
           EXTRACT(EPOCH FROM (pi.completed_at - pi.started_at))::int AS duration_seconds
    FROM public.planner_items pi
    LEFT JOIN public.activity_biometric_summary abs
      ON abs.planner_item_id = pi.id
    WHERE pi.is_deleted = false
      AND pi.status = 'completed'
      AND pi.started_at IS NOT NULL
      AND pi.completed_at IS NOT NULL
      AND abs.id IS NULL
      AND pi.completed_at >= now() - interval '3 days'
  ), hr_metric AS (
    SELECT id FROM public.health_metric_types WHERE key = 'heart_rate' LIMIT 1
  ), agg AS (
    SELECT
      c.planner_item_id, c.family_id, c.activity_concept_id, c.occurred_on, c.duration_seconds,
      AVG(h.value_numeric)::numeric AS hr_avg,
      MAX(h.value_numeric)::numeric AS hr_max,
      COUNT(*) FILTER (WHERE h.value_numeric > 140)::int AS spike_count,
      COUNT(*)::int AS sample_count
    FROM completed c
    LEFT JOIN public.health_observations h
      ON h.family_id = c.family_id
     AND h.metric_type_id = (SELECT id FROM hr_metric)
     AND h.observed_at BETWEEN c.started_at AND c.completed_at
     AND h.is_deleted = false
    GROUP BY 1,2,3,4,5
  ), inserted AS (
    INSERT INTO public.activity_biometric_summary
      (family_id, activity_concept_id, planner_item_id, occurred_on,
       hr_avg, hr_max, spike_count, sample_count, duration_seconds,
       stress_score)
    SELECT
      family_id, activity_concept_id, planner_item_id, occurred_on,
      hr_avg, hr_max, spike_count, sample_count, duration_seconds,
      CASE WHEN hr_avg IS NULL OR hr_max IS NULL THEN NULL
           ELSE LEAST(1.0,
             (COALESCE(spike_count,0) * 0.2)
             + GREATEST(0, (COALESCE(hr_max,0) - 120) / 80.0)
           )
      END
    FROM agg
    RETURNING 1
  )
  SELECT count(*) INTO v_count FROM inserted;
  RETURN v_count;
END;
$$;

-- 6. Schedule pg_cron jobs (idempotent: unschedule if already present)
DO $$
BEGIN
  PERFORM cron.unschedule('health-rollup-minute');
EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$
BEGIN
  PERFORM cron.unschedule('health-purge-raw');
EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$
BEGIN
  PERFORM cron.unschedule('health-rollup-daily');
EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$
BEGIN
  PERFORM cron.unschedule('activity-biometric-closeout');
EXCEPTION WHEN OTHERS THEN NULL; END $$;

SELECT cron.schedule('health-rollup-minute',  '*/5 * * * *', $$SELECT public.rollup_health_minute();$$);
SELECT cron.schedule('health-purge-raw',      '7 * * * *',   $$SELECT public.purge_health_raw();$$);
SELECT cron.schedule('health-rollup-daily',   '15 2 * * *',  $$SELECT public.rollup_health_daily();$$);
SELECT cron.schedule('activity-biometric-closeout', '30 2 * * *', $$SELECT public.close_out_activity_biometrics();$$);
