-- Phase 4 — Medications: per-family extension of health_metric_types.

ALTER TABLE public.health_metric_types
  ADD COLUMN IF NOT EXISTS family_id uuid NULL REFERENCES public.families(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS category text NULL;

-- Backfill category for existing global presets.
UPDATE public.health_metric_types
   SET category = CASE
     WHEN key IN ('weight', 'height', 'head_circumference') THEN 'growth'
     WHEN key = 'bowel_movement' THEN 'bodily'
     ELSE 'vital'
   END
 WHERE category IS NULL;

-- Replace the single-column UNIQUE(key) with partial uniques so per-family meds
-- can reuse keys across families without colliding with globals.
ALTER TABLE public.health_metric_types DROP CONSTRAINT IF EXISTS health_metric_types_key_key;
CREATE UNIQUE INDEX IF NOT EXISTS health_metric_types_global_key_uidx
  ON public.health_metric_types (key)
  WHERE family_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS health_metric_types_family_key_uidx
  ON public.health_metric_types (family_id, key)
  WHERE family_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS health_metric_types_family_category_idx
  ON public.health_metric_types (family_id, category);

-- RLS policies. Existing SELECT policy already returns global rows; replace it
-- with one that also exposes the caller's own family rows.
DROP POLICY IF EXISTS "Family members can view health metric types" ON public.health_metric_types;

CREATE POLICY "read globals + own family"
  ON public.health_metric_types
  FOR SELECT
  TO authenticated
  USING (
    is_deleted = false
    AND (family_id IS NULL OR public.is_family_member(family_id))
  );

CREATE POLICY "insert own family meds"
  ON public.health_metric_types
  FOR INSERT
  TO authenticated
  WITH CHECK (
    family_id IS NOT NULL
    AND public.can_manage_family(family_id)
    AND category = 'medication'
  );

CREATE POLICY "update own family meds"
  ON public.health_metric_types
  FOR UPDATE
  TO authenticated
  USING (
    family_id IS NOT NULL
    AND public.can_manage_family(family_id)
  )
  WITH CHECK (
    family_id IS NOT NULL
    AND public.can_manage_family(family_id)
    AND category = 'medication'
  );

CREATE POLICY "delete own family meds"
  ON public.health_metric_types
  FOR DELETE
  TO authenticated
  USING (
    family_id IS NOT NULL
    AND public.can_manage_family(family_id)
  );