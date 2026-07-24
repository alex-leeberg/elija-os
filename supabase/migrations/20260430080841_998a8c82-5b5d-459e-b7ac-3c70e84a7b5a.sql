-- Add normalized tags array to activity_concepts
ALTER TABLE public.activity_concepts
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';

-- Backfill from category (lowercased, trimmed); skip NULL/empty
UPDATE public.activity_concepts
SET tags = ARRAY[lower(trim(category))]
WHERE (tags IS NULL OR array_length(tags, 1) IS NULL)
  AND category IS NOT NULL
  AND length(trim(category)) > 0;

-- Normalization trigger: lowercase, trim, drop empties, dedupe
CREATE OR REPLACE FUNCTION public.normalize_activity_concept_tags()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.tags IS NULL THEN
    NEW.tags := '{}';
  ELSE
    NEW.tags := COALESCE(
      (
        SELECT array_agg(DISTINCT t ORDER BY t)
        FROM (
          SELECT lower(trim(unnest(NEW.tags))) AS t
        ) cleaned
        WHERE t IS NOT NULL AND length(t) > 0
      ),
      '{}'::text[]
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_activity_concepts_normalize_tags ON public.activity_concepts;
CREATE TRIGGER trg_activity_concepts_normalize_tags
  BEFORE INSERT OR UPDATE ON public.activity_concepts
  FOR EACH ROW EXECUTE FUNCTION public.normalize_activity_concept_tags();

-- GIN index for fast tag filtering
CREATE INDEX IF NOT EXISTS activity_concepts_tags_gin
  ON public.activity_concepts USING gin (tags);