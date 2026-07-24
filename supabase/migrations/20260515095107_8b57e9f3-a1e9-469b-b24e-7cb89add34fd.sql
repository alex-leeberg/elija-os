-- 1. Register the bowel_movement metric type (idempotent).
INSERT INTO public.health_metric_types (key, label, unit, metadata)
VALUES (
  'bowel_movement',
  'Bowel Movement',
  NULL,
  jsonb_build_object(
    'value_kind', 'text',
    'allowed_text_values', jsonb_build_array('soft', 'normal', 'hard'),
    'category', 'logbook'
  )
)
ON CONFLICT (key) DO UPDATE
  SET metadata = EXCLUDED.metadata,
      updated_at = now();

-- 2. is_custom flag on nutrition_tags.
ALTER TABLE public.nutrition_tags
  ADD COLUMN IF NOT EXISTS is_custom boolean NOT NULL DEFAULT false;
