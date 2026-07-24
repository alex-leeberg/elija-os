-- Phase 5.1 — Monotropism data model

-- 1) locations table
CREATE TABLE public.locations (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  family_id uuid NOT NULL,
  label text NOT NULL,
  zone text NOT NULL,
  short_code smallint NOT NULL,
  sort_order smallint NOT NULL DEFAULT 0,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  CONSTRAINT locations_zone_check
    CHECK (zone IN ('ground_floor','upstairs','outside','vehicle','other')),
  CONSTRAINT locations_label_len_check
    CHECK (char_length(label) BETWEEN 1 AND 80)
);

CREATE UNIQUE INDEX idx_locations_family_short_code_active
  ON public.locations (family_id, short_code)
  WHERE is_deleted = false;

CREATE UNIQUE INDEX idx_locations_family_label_active
  ON public.locations (family_id, lower(label))
  WHERE is_deleted = false;

CREATE INDEX idx_locations_family_zone
  ON public.locations (family_id, zone)
  WHERE is_deleted = false;

ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view locations"
  ON public.locations
  FOR SELECT
  TO authenticated
  USING (is_family_member(family_id) AND is_deleted = false);

CREATE POLICY "Family managers can create locations"
  ON public.locations
  FOR INSERT
  TO authenticated
  WITH CHECK (can_manage_family(family_id));

CREATE POLICY "Family managers can update locations"
  ON public.locations
  FOR UPDATE
  TO authenticated
  USING (can_manage_family(family_id))
  WITH CHECK (can_manage_family(family_id));

CREATE TRIGGER trg_locations_updated_at
  BEFORE UPDATE ON public.locations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2) activity_concepts new columns
ALTER TABLE public.activity_concepts
  ADD COLUMN location_id uuid REFERENCES public.locations(id),
  ADD COLUMN energy_impact text,
  ADD COLUMN hyperfocus_risk boolean NOT NULL DEFAULT false,
  ADD COLUMN requires_transition_support boolean NOT NULL DEFAULT false,
  ADD COLUMN cognitive_load_int smallint;

ALTER TABLE public.activity_concepts
  ADD CONSTRAINT activity_concepts_energy_impact_check
  CHECK (energy_impact IS NULL OR energy_impact IN ('charge','drain','neutral'));

ALTER TABLE public.activity_concepts
  ADD CONSTRAINT activity_concepts_cognitive_load_int_check
  CHECK (cognitive_load_int IS NULL OR cognitive_load_int BETWEEN 1 AND 3);

CREATE INDEX idx_activity_concepts_family_location_id
  ON public.activity_concepts (family_id, location_id)
  WHERE is_deleted = false;

-- 3) Backfill cognitive_load_int from the text enum
UPDATE public.activity_concepts
   SET cognitive_load_int = CASE cognitive_load
     WHEN 'easy'   THEN 1
     WHEN 'medium' THEN 2
     WHEN 'hard'   THEN 3
     ELSE NULL
   END
 WHERE cognitive_load IS NOT NULL
   AND cognitive_load_int IS NULL;