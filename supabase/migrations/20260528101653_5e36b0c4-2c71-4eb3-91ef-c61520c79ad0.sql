-- 1. Seed standard lab metric types (global rows, family_id IS NULL)
INSERT INTO public.health_metric_types (key, label, unit)
SELECT v.key, v.label, v.unit
FROM (VALUES
  ('hb',        'Hemoglobin',        'g/dL'),
  ('hct',       'Hematocrit',        '%'),
  ('wbc',       'White Blood Cells', '10^3/µL'),
  ('rbc',       'Red Blood Cells',   '10^6/µL'),
  ('platelets', 'Platelets',         '10^3/µL'),
  ('crp',       'C-Reactive Protein','mg/L'),
  ('ferritin',  'Ferritin',          'ng/mL')
) AS v(key, label, unit)
WHERE NOT EXISTS (
  SELECT 1 FROM public.health_metric_types t
  WHERE t.key = v.key AND t.family_id IS NULL
);

-- 2. Provenance column
ALTER TABLE public.health_observations
  ADD COLUMN IF NOT EXISTS origin_label text;

CREATE INDEX IF NOT EXISTS idx_health_observations_origin_label
  ON public.health_observations(family_id, origin_label)
  WHERE origin_label IS NOT NULL AND is_deleted = false;

-- 3. OCR idempotency
CREATE UNIQUE INDEX IF NOT EXISTS uniq_health_obs_ocr_per_doc_metric_time
  ON public.health_observations (
    family_id,
    metric_type_id,
    observed_at,
    ((metadata->>'source_document_id'))
  )
  WHERE source = 'ocr_drive'
    AND (metadata->>'source_document_id') IS NOT NULL
    AND is_deleted = false;

-- 4. Backfill threshold
ALTER TABLE public.family_settings
  ADD COLUMN IF NOT EXISTS backfill_threshold_months integer NOT NULL DEFAULT 6
    CHECK (backfill_threshold_months >= 0 AND backfill_threshold_months <= 240);
