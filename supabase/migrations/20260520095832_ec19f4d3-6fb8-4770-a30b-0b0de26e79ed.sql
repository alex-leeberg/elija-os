CREATE INDEX IF NOT EXISTS planned_day_items_lookup_idx
  ON public.planned_day_items (planned_day_id, family_id, is_deleted, position);