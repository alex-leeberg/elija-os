-- ============================================================
-- Tick-Tock Planner Phase 1 — persisted day plans
-- ============================================================

CREATE TABLE public.planned_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  plan_date date NOT NULL,
  status text NOT NULL DEFAULT 'draft', -- draft | active | archived
  template_id uuid NULL,
  source text NOT NULL DEFAULT 'manual', -- manual | ai | cron
  model text NULL,
  prompt_hash text NULL,
  generated_at timestamptz NULL,
  generated_by uuid NULL,
  is_locked boolean NOT NULL DEFAULT false,
  is_deleted boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NULL,
  updated_by uuid NULL
);

CREATE UNIQUE INDEX planned_days_family_date_active_uidx
  ON public.planned_days(family_id, plan_date)
  WHERE is_deleted = false;

CREATE INDEX planned_days_family_date_idx
  ON public.planned_days(family_id, plan_date DESC);

CREATE TABLE public.planned_day_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  planned_day_id uuid NOT NULL REFERENCES public.planned_days(id) ON DELETE CASCADE,
  family_id uuid NOT NULL,
  position integer NOT NULL DEFAULT 0,
  day_segment text NOT NULL DEFAULT 'morning', -- morning|late_morning|noon|afternoon|evening
  start_time time NULL,
  end_time time NULL,
  activity_concept_id uuid NULL,
  concept_key text NULL,
  label text NOT NULL,
  symbol text NULL,
  min_duration_seconds integer NOT NULL DEFAULT 0,
  cognitive_load smallint NULL,
  location_id uuid NULL,
  ai_rationale text NULL,
  source text NOT NULL DEFAULT 'ai', -- template | ai | manual | calendar
  is_locked boolean NOT NULL DEFAULT false,
  is_deleted boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX planned_day_items_day_position_idx
  ON public.planned_day_items(planned_day_id, position);
CREATE INDEX planned_day_items_family_idx
  ON public.planned_day_items(family_id);

-- updated_at triggers
CREATE TRIGGER planned_days_set_updated_at
  BEFORE UPDATE ON public.planned_days
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER planned_day_items_set_updated_at
  BEFORE UPDATE ON public.planned_day_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Validation trigger: keep plan_date sane (last 90 days .. next 60 days)
CREATE OR REPLACE FUNCTION public.validate_planned_day_date()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.plan_date < (current_date - INTERVAL '90 days')
     OR NEW.plan_date > (current_date + INTERVAL '60 days') THEN
    RAISE EXCEPTION 'planned_days.plan_date out of allowed window (-90d..+60d): %', NEW.plan_date;
  END IF;
  IF NEW.status NOT IN ('draft','active','archived') THEN
    RAISE EXCEPTION 'invalid planned_days.status: %', NEW.status;
  END IF;
  IF NEW.source NOT IN ('manual','ai','cron') THEN
    RAISE EXCEPTION 'invalid planned_days.source: %', NEW.source;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER planned_days_validate
  BEFORE INSERT OR UPDATE ON public.planned_days
  FOR EACH ROW EXECUTE FUNCTION public.validate_planned_day_date();

CREATE OR REPLACE FUNCTION public.validate_planned_day_item()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.day_segment NOT IN ('morning','late_morning','noon','afternoon','evening') THEN
    RAISE EXCEPTION 'invalid planned_day_items.day_segment: %', NEW.day_segment;
  END IF;
  IF NEW.source NOT IN ('template','ai','manual','calendar') THEN
    RAISE EXCEPTION 'invalid planned_day_items.source: %', NEW.source;
  END IF;
  IF NEW.cognitive_load IS NOT NULL AND (NEW.cognitive_load < 1 OR NEW.cognitive_load > 3) THEN
    RAISE EXCEPTION 'invalid planned_day_items.cognitive_load: %', NEW.cognitive_load;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER planned_day_items_validate
  BEFORE INSERT OR UPDATE ON public.planned_day_items
  FOR EACH ROW EXECUTE FUNCTION public.validate_planned_day_item();

-- RLS
ALTER TABLE public.planned_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planned_day_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view planned days"
  ON public.planned_days FOR SELECT TO authenticated
  USING (is_family_member(family_id) AND is_deleted = false);

CREATE POLICY "Family managers can insert planned days"
  ON public.planned_days FOR INSERT TO authenticated
  WITH CHECK (can_manage_family(family_id));

CREATE POLICY "Family managers can update planned days"
  ON public.planned_days FOR UPDATE TO authenticated
  USING (can_manage_family(family_id))
  WITH CHECK (can_manage_family(family_id));

CREATE POLICY "Family members can view planned day items"
  ON public.planned_day_items FOR SELECT TO authenticated
  USING (is_family_member(family_id) AND is_deleted = false);

CREATE POLICY "Family managers can insert planned day items"
  ON public.planned_day_items FOR INSERT TO authenticated
  WITH CHECK (can_manage_family(family_id));

CREATE POLICY "Family managers can update planned day items"
  ON public.planned_day_items FOR UPDATE TO authenticated
  USING (can_manage_family(family_id))
  WITH CHECK (can_manage_family(family_id));

CREATE POLICY "Family managers can delete planned day items"
  ON public.planned_day_items FOR DELETE TO authenticated
  USING (can_manage_family(family_id));
