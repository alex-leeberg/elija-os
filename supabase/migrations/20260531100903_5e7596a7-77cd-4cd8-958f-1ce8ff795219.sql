-- 1. Apple Health / external-source idempotency ----------------------
ALTER TABLE public.health_observations
  ADD COLUMN IF NOT EXISTS external_id text;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_health_obs_source_external_id
  ON public.health_observations (source, external_id)
  WHERE external_id IS NOT NULL AND is_deleted = false;

-- 2. Forensic baseline table -----------------------------------------
CREATE TABLE IF NOT EXISTS public.migration_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  baseline_label text NOT NULL,
  table_name text NOT NULL,
  row_count bigint NOT NULL,
  digest text NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

GRANT SELECT ON public.migration_audit TO authenticated;
GRANT ALL ON public.migration_audit TO service_role;

ALTER TABLE public.migration_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read migration audit"
  ON public.migration_audit FOR SELECT
  TO authenticated USING (true);

CREATE INDEX IF NOT EXISTS idx_migration_audit_label_table
  ON public.migration_audit (baseline_label, table_name);

CREATE INDEX IF NOT EXISTS idx_migration_audit_captured_at
  ON public.migration_audit (captured_at DESC);