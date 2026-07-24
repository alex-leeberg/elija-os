-- Phase: Custom metric creation — relax INSERT/UPDATE/DELETE on health_metric_types
-- so family managers can create custom trackers across any category (vital, bodily,
-- growth, custom), not just 'medication'. Globals (family_id IS NULL) remain
-- managed centrally and are not writable from the app.

DROP POLICY IF EXISTS "insert own family meds" ON public.health_metric_types;
DROP POLICY IF EXISTS "update own family meds" ON public.health_metric_types;
DROP POLICY IF EXISTS "delete own family meds" ON public.health_metric_types;

CREATE POLICY "managers insert family metrics"
  ON public.health_metric_types
  FOR INSERT
  TO authenticated
  WITH CHECK (
    family_id IS NOT NULL
    AND can_manage_family(family_id)
  );

CREATE POLICY "managers update family metrics"
  ON public.health_metric_types
  FOR UPDATE
  TO authenticated
  USING (
    family_id IS NOT NULL
    AND can_manage_family(family_id)
  )
  WITH CHECK (
    family_id IS NOT NULL
    AND can_manage_family(family_id)
  );

CREATE POLICY "managers delete family metrics"
  ON public.health_metric_types
  FOR DELETE
  TO authenticated
  USING (
    family_id IS NOT NULL
    AND can_manage_family(family_id)
  );

-- Index to keep the "list trackable metrics for this family" query fast.
CREATE INDEX IF NOT EXISTS health_metric_types_family_visible_idx
  ON public.health_metric_types (family_id, is_deleted, category)
  WHERE is_deleted = false;