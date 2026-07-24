ALTER TABLE public.planned_day_items
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS completed_by uuid;

CREATE INDEX IF NOT EXISTS planned_day_items_family_completed_idx
  ON public.planned_day_items(family_id, completed_at);