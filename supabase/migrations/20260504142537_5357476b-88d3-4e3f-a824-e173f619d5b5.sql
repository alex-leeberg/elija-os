-- Phase 8.6 — device_location_pings (append-only Health/Geo column history)
CREATE TABLE public.device_location_pings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  device_id uuid,
  observed_at timestamptz NOT NULL DEFAULT now(),
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  accuracy_m numeric,
  altitude_m numeric,
  speed_mps numeric,
  heading_deg numeric,
  battery_pct numeric,
  source text NOT NULL DEFAULT 'device',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);

CREATE INDEX idx_device_location_pings_family_time
  ON public.device_location_pings (family_id, observed_at DESC);

CREATE INDEX idx_device_location_pings_device_time
  ON public.device_location_pings (device_id, observed_at DESC)
  WHERE device_id IS NOT NULL;

ALTER TABLE public.device_location_pings ENABLE ROW LEVEL SECURITY;

-- Append-only: family members can read; caregivers can insert; no update/delete.
CREATE POLICY "Family members can view location pings"
  ON public.device_location_pings
  FOR SELECT TO authenticated
  USING (public.is_family_member(family_id));

CREATE POLICY "Caregivers can insert location pings"
  ON public.device_location_pings
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_family(family_id));
