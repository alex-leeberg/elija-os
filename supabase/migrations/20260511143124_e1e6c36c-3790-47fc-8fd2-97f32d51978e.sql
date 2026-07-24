
-- Day Type architecture
ALTER TABLE public.day_templates
  ADD COLUMN IF NOT EXISTS day_type text NOT NULL DEFAULT 'standard'
  CHECK (day_type IN ('standard','holiday_home','holiday_trip','holiday_transit'));

UPDATE public.day_templates SET day_type = 'holiday_home' WHERE applies_on_vacation = true;

ALTER TABLE public.planned_days
  ADD COLUMN IF NOT EXISTS day_type text NOT NULL DEFAULT 'standard'
  CHECK (day_type IN ('standard','holiday_home','holiday_trip','holiday_transit'));

CREATE INDEX IF NOT EXISTS day_templates_family_day_type_idx
  ON public.day_templates(family_id, day_type) WHERE is_deleted = false;
