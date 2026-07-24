ALTER TABLE public.activity_concepts
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS cognitive_load text,
  ADD COLUMN IF NOT EXISTS behavior_notes text;

ALTER TABLE public.activity_concepts
  DROP CONSTRAINT IF EXISTS activity_concepts_cognitive_load_check;
ALTER TABLE public.activity_concepts
  ADD CONSTRAINT activity_concepts_cognitive_load_check
  CHECK (cognitive_load IS NULL OR cognitive_load IN ('easy','medium','hard'));

ALTER TABLE public.activity_concepts
  DROP CONSTRAINT IF EXISTS activity_concepts_behavior_notes_len;
ALTER TABLE public.activity_concepts
  ADD CONSTRAINT activity_concepts_behavior_notes_len
  CHECK (behavior_notes IS NULL OR char_length(behavior_notes) <= 2000);

CREATE INDEX IF NOT EXISTS idx_activity_concepts_family_location
  ON public.activity_concepts (family_id, location)
  WHERE is_deleted = false;