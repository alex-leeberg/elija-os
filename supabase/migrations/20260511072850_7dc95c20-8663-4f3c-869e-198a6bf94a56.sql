-- Phase 3: Routines
ALTER TABLE public.planned_day_items
  ADD COLUMN IF NOT EXISTS parent_item_id uuid NULL REFERENCES public.planned_day_items(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS is_routine boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS routine_color text NULL;

CREATE INDEX IF NOT EXISTS idx_planned_day_items_parent
  ON public.planned_day_items(parent_item_id)
  WHERE parent_item_id IS NOT NULL;

-- Enforce single level of nesting: a child cannot itself be referenced as a parent.
CREATE OR REPLACE FUNCTION public.enforce_planned_item_single_nesting()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  parent_has_parent uuid;
BEGIN
  IF NEW.parent_item_id IS NOT NULL THEN
    SELECT parent_item_id INTO parent_has_parent
    FROM public.planned_day_items
    WHERE id = NEW.parent_item_id;
    IF parent_has_parent IS NOT NULL THEN
      RAISE EXCEPTION 'Routines cannot be nested more than one level (parent % already has a parent)', NEW.parent_item_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_planned_items_single_nesting ON public.planned_day_items;
CREATE TRIGGER trg_planned_items_single_nesting
BEFORE INSERT OR UPDATE OF parent_item_id ON public.planned_day_items
FOR EACH ROW EXECUTE FUNCTION public.enforce_planned_item_single_nesting();

-- Phase 4: Unified templates
ALTER TABLE public.day_templates
  ADD COLUMN IF NOT EXISTS applies_on_vacation boolean NOT NULL DEFAULT false;

ALTER TABLE public.planned_day_items
  ADD COLUMN IF NOT EXISTS template_id uuid NULL REFERENCES public.day_templates(id) ON DELETE CASCADE;

ALTER TABLE public.planned_day_items
  ALTER COLUMN planned_day_id DROP NOT NULL;

-- Exactly one of planned_day_id / template_id must be set.
ALTER TABLE public.planned_day_items
  DROP CONSTRAINT IF EXISTS planned_day_items_owner_xor;
ALTER TABLE public.planned_day_items
  ADD CONSTRAINT planned_day_items_owner_xor
  CHECK (
    (planned_day_id IS NOT NULL AND template_id IS NULL)
    OR (planned_day_id IS NULL AND template_id IS NOT NULL)
  );

CREATE INDEX IF NOT EXISTS idx_planned_day_items_template
  ON public.planned_day_items(template_id)
  WHERE template_id IS NOT NULL;
