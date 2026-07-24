-- 1. Hard-delete orphaned soft-deleted template_items rows.
DELETE FROM public.template_items
WHERE is_deleted = true;

-- 2. Soft-delete any non-deleted templates that no longer have any active items.
UPDATE public.templates t
SET is_deleted = true,
    updated_at = now()
WHERE t.is_deleted = false
  AND NOT EXISTS (
    SELECT 1
    FROM public.template_items ti
    WHERE ti.template_id = t.id
      AND ti.is_deleted = false
  );