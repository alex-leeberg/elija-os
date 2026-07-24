ALTER TABLE public.planned_day_items
  ADD COLUMN IF NOT EXISTS deletion_reason text NULL;

COMMENT ON COLUMN public.planned_day_items.deletion_reason IS
  'When is_deleted=true, why: template_overwrite | admin_remove | rollover_sweep | cascade_parent. NULL when not deleted. Used by completeDevicePlannerItem to decide if an offline-replay completion may resurrect the row.';

CREATE INDEX IF NOT EXISTS idx_planned_day_items_deleted_reason
  ON public.planned_day_items (family_id, deletion_reason)
  WHERE is_deleted = true;