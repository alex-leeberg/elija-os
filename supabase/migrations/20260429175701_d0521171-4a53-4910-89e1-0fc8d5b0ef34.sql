ALTER TABLE public.activity_concepts
ADD COLUMN IF NOT EXISTS parent_concept_id uuid NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'activity_concepts_parent_concept_id_fkey'
      AND conrelid = 'public.activity_concepts'::regclass
  ) THEN
    ALTER TABLE public.activity_concepts
    ADD CONSTRAINT activity_concepts_parent_concept_id_fkey
    FOREIGN KEY (parent_concept_id)
    REFERENCES public.activity_concepts(id)
    ON DELETE SET NULL;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_activity_concepts_family_concept_key_active
ON public.activity_concepts (family_id, concept_key)
WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS idx_activity_concepts_family_parent
ON public.activity_concepts (family_id, parent_concept_id)
WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS idx_symbol_sets_family_active
ON public.symbol_sets (family_id, updated_at DESC)
WHERE is_deleted = false;

CREATE UNIQUE INDEX IF NOT EXISTS idx_symbol_assets_family_set_concept_active
ON public.symbol_assets (family_id, symbol_set_id, activity_concept_id)
WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS idx_symbol_assets_set_updated
ON public.symbol_assets (symbol_set_id, updated_at DESC)
WHERE is_deleted = false;