
-- =========================================================
-- Phase 8.1 — Life Timeline foundation
-- =========================================================

-- Metric definitions (data-driven heatmap shading) -------------------
CREATE TABLE IF NOT EXISTS public.day_metric_definitions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  metric_key  text NOT NULL,
  label       text NOT NULL,
  scale_min   numeric NOT NULL DEFAULT 1,
  scale_max   numeric NOT NULL DEFAULT 5,
  colorway    text NOT NULL DEFAULT 'mood',
  sort_order  smallint NOT NULL DEFAULT 0,
  is_default  boolean NOT NULL DEFAULT false,
  is_deleted  boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, metric_key)
);

ALTER TABLE public.day_metric_definitions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view metric defs"
  ON public.day_metric_definitions FOR SELECT TO authenticated
  USING (public.is_family_member(family_id) AND is_deleted = false);

CREATE POLICY "Family managers can insert metric defs"
  ON public.day_metric_definitions FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_family(family_id));

CREATE POLICY "Family managers can update metric defs"
  ON public.day_metric_definitions FOR UPDATE TO authenticated
  USING (public.can_manage_family(family_id))
  WITH CHECK (public.can_manage_family(family_id));

-- Day index ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.day_index (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id       uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  day_date        date NOT NULL,
  mood_avg        numeric,
  sleep_avg       numeric,
  event_count     integer NOT NULL DEFAULT 0,
  document_count  integer NOT NULL DEFAULT 0,
  logbook_count   integer NOT NULL DEFAULT 0,
  nutrition_count integer NOT NULL DEFAULT 0,
  planner_count   integer NOT NULL DEFAULT 0,
  health_count    integer NOT NULL DEFAULT 0,
  has_clinic      boolean NOT NULL DEFAULT false,
  has_holiday     boolean NOT NULL DEFAULT false,
  has_document    boolean NOT NULL DEFAULT false,
  has_meltdown    boolean NOT NULL DEFAULT false,
  dominant_tags   text[] NOT NULL DEFAULT '{}',
  summary         text,
  metadata        jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, day_date)
);

CREATE INDEX IF NOT EXISTS day_index_family_date_idx
  ON public.day_index (family_id, day_date DESC);

ALTER TABLE public.day_index ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view day index"
  ON public.day_index FOR SELECT TO authenticated
  USING (public.is_family_member(family_id));

CREATE POLICY "Family managers can insert day index"
  ON public.day_index FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_family(family_id));

CREATE POLICY "Family managers can update day index"
  ON public.day_index FOR UPDATE TO authenticated
  USING (public.can_manage_family(family_id))
  WITH CHECK (public.can_manage_family(family_id));

-- Day badges (multiple per day) -------------------------------------
CREATE TABLE IF NOT EXISTS public.day_badges (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  day_date      date NOT NULL,
  kind          text NOT NULL,        -- clinic | holiday | document | meltdown | travel | custom
  icon          text,
  color         text,
  label         text,
  related_table text,
  related_id    uuid,
  is_deleted    boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  created_by    uuid
);

CREATE INDEX IF NOT EXISTS day_badges_family_date_idx
  ON public.day_badges (family_id, day_date);

ALTER TABLE public.day_badges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view day badges"
  ON public.day_badges FOR SELECT TO authenticated
  USING (public.is_family_member(family_id) AND is_deleted = false);

CREATE POLICY "Family managers can manage day badges"
  ON public.day_badges FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_family(family_id));

CREATE POLICY "Family managers can update day badges"
  ON public.day_badges FOR UPDATE TO authenticated
  USING (public.can_manage_family(family_id))
  WITH CHECK (public.can_manage_family(family_id));

-- Refresh helper ----------------------------------------------------
CREATE OR REPLACE FUNCTION public.refresh_day_index(_family_id uuid, _day date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mood          numeric;
  v_sleep         numeric;
  v_logbook_cnt   integer;
  v_nutrition_cnt integer;
  v_planner_cnt   integer;
  v_document_cnt  integer;
  v_health_cnt    integer;
  v_has_document  boolean;
  v_dominant_tags text[];
  v_event_count   integer;
BEGIN
  IF _family_id IS NULL OR _day IS NULL THEN
    RETURN;
  END IF;

  SELECT AVG(mood_rating)::numeric, AVG(sleep_rating)::numeric, COUNT(*)
    INTO v_mood, v_sleep, v_logbook_cnt
  FROM public.daily_logbook_entries
  WHERE family_id = _family_id
    AND entry_date = _day
    AND is_deleted = false;

  SELECT COUNT(*) INTO v_nutrition_cnt
  FROM public.nutrition_logs
  WHERE family_id = _family_id
    AND log_date = _day
    AND is_deleted = false;

  SELECT COUNT(*) INTO v_planner_cnt
  FROM public.planner_items
  WHERE family_id = _family_id
    AND scheduled_for = _day
    AND is_deleted = false;

  SELECT COUNT(*) INTO v_document_cnt
  FROM public.documents_registry
  WHERE family_id = _family_id
    AND COALESCE(document_date, created_at::date) = _day
    AND is_deleted = false;

  v_has_document := v_document_cnt > 0;

  SELECT COUNT(*) INTO v_health_cnt
  FROM public.health_observations
  WHERE family_id = _family_id
    AND observed_at::date = _day
    AND is_deleted = false;

  -- Dominant nutrition tags (top 5 by frequency)
  SELECT COALESCE(array_agg(tag ORDER BY freq DESC), '{}'::text[])
    INTO v_dominant_tags
  FROM (
    SELECT tag, COUNT(*) AS freq
    FROM public.nutrition_logs nl, unnest(nl.tag_keys) AS tag
    WHERE nl.family_id = _family_id
      AND nl.log_date = _day
      AND nl.is_deleted = false
    GROUP BY tag
    ORDER BY freq DESC
    LIMIT 5
  ) t;

  v_event_count :=
    COALESCE(v_logbook_cnt, 0) + COALESCE(v_nutrition_cnt, 0) +
    COALESCE(v_planner_cnt, 0) + COALESCE(v_document_cnt, 0) +
    COALESCE(v_health_cnt, 0);

  IF v_event_count = 0 AND v_mood IS NULL AND v_sleep IS NULL THEN
    DELETE FROM public.day_index
     WHERE family_id = _family_id AND day_date = _day;
    RETURN;
  END IF;

  INSERT INTO public.day_index (
    family_id, day_date, mood_avg, sleep_avg,
    event_count, document_count, logbook_count, nutrition_count, planner_count, health_count,
    has_document, dominant_tags, updated_at
  ) VALUES (
    _family_id, _day, v_mood, v_sleep,
    v_event_count, v_document_cnt, v_logbook_cnt, v_nutrition_cnt, v_planner_cnt, v_health_cnt,
    v_has_document, COALESCE(v_dominant_tags, '{}'::text[]), now()
  )
  ON CONFLICT (family_id, day_date) DO UPDATE SET
    mood_avg        = EXCLUDED.mood_avg,
    sleep_avg       = EXCLUDED.sleep_avg,
    event_count     = EXCLUDED.event_count,
    document_count  = EXCLUDED.document_count,
    logbook_count   = EXCLUDED.logbook_count,
    nutrition_count = EXCLUDED.nutrition_count,
    planner_count   = EXCLUDED.planner_count,
    health_count    = EXCLUDED.health_count,
    has_document    = EXCLUDED.has_document,
    dominant_tags   = EXCLUDED.dominant_tags,
    updated_at      = now();
END;
$$;

-- Generic AFTER trigger function ------------------------------------
CREATE OR REPLACE FUNCTION public.tg_refresh_day_index()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_family uuid;
  v_day    date;
BEGIN
  -- Resolve family_id and day from row + table
  v_family := COALESCE(NEW.family_id, OLD.family_id);

  IF TG_TABLE_NAME = 'daily_logbook_entries' THEN
    v_day := COALESCE(NEW.entry_date, OLD.entry_date);
  ELSIF TG_TABLE_NAME = 'nutrition_logs' THEN
    v_day := COALESCE(NEW.log_date, OLD.log_date);
  ELSIF TG_TABLE_NAME = 'planner_items' THEN
    v_day := COALESCE(NEW.scheduled_for, OLD.scheduled_for);
  ELSIF TG_TABLE_NAME = 'documents_registry' THEN
    v_day := COALESCE(NEW.document_date, OLD.document_date,
                      NEW.created_at::date, OLD.created_at::date);
  ELSIF TG_TABLE_NAME = 'health_observations' THEN
    v_day := COALESCE(NEW.observed_at::date, OLD.observed_at::date);
  END IF;

  IF v_family IS NOT NULL AND v_day IS NOT NULL THEN
    PERFORM public.refresh_day_index(v_family, v_day);
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Wire triggers -----------------------------------------------------
DROP TRIGGER IF EXISTS day_index_logbook ON public.daily_logbook_entries;
CREATE TRIGGER day_index_logbook
  AFTER INSERT OR UPDATE OR DELETE ON public.daily_logbook_entries
  FOR EACH ROW EXECUTE FUNCTION public.tg_refresh_day_index();

DROP TRIGGER IF EXISTS day_index_nutrition ON public.nutrition_logs;
CREATE TRIGGER day_index_nutrition
  AFTER INSERT OR UPDATE OR DELETE ON public.nutrition_logs
  FOR EACH ROW EXECUTE FUNCTION public.tg_refresh_day_index();

DROP TRIGGER IF EXISTS day_index_planner ON public.planner_items;
CREATE TRIGGER day_index_planner
  AFTER INSERT OR UPDATE OR DELETE ON public.planner_items
  FOR EACH ROW EXECUTE FUNCTION public.tg_refresh_day_index();

DROP TRIGGER IF EXISTS day_index_documents ON public.documents_registry;
CREATE TRIGGER day_index_documents
  AFTER INSERT OR UPDATE OR DELETE ON public.documents_registry
  FOR EACH ROW EXECUTE FUNCTION public.tg_refresh_day_index();

DROP TRIGGER IF EXISTS day_index_health ON public.health_observations;
CREATE TRIGGER day_index_health
  AFTER INSERT OR UPDATE OR DELETE ON public.health_observations
  FOR EACH ROW EXECUTE FUNCTION public.tg_refresh_day_index();

-- Seed default metrics for every existing family --------------------
INSERT INTO public.day_metric_definitions (family_id, metric_key, label, scale_min, scale_max, colorway, sort_order, is_default)
SELECT f.id, 'mood',  'Mood',  1, 5, 'mood',  0, true  FROM public.families f
ON CONFLICT (family_id, metric_key) DO NOTHING;

INSERT INTO public.day_metric_definitions (family_id, metric_key, label, scale_min, scale_max, colorway, sort_order, is_default)
SELECT f.id, 'sleep', 'Sleep', 1, 5, 'sleep', 1, false FROM public.families f
ON CONFLICT (family_id, metric_key) DO NOTHING;

-- Backfill the last 365 days of day_index for every family ----------
DO $$
DECLARE
  fam record;
  d   date;
BEGIN
  FOR fam IN SELECT id FROM public.families WHERE is_deleted = false LOOP
    FOR d IN
      SELECT generate_series((CURRENT_DATE - INTERVAL '365 days')::date, CURRENT_DATE, '1 day')::date
    LOOP
      PERFORM public.refresh_day_index(fam.id, d);
    END LOOP;
  END LOOP;
END $$;
