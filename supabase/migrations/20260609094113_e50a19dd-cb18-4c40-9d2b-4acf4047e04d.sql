
-- 1. calendar_days: cached holiday/school-holiday calendar (offline source of truth)
CREATE TABLE public.calendar_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  region_code text NOT NULL,
  date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('public_holiday','school_holiday','regular')),
  name text,
  source text NOT NULL DEFAULT 'openholidaysapi',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  is_deleted boolean NOT NULL DEFAULT false
);

GRANT SELECT ON public.calendar_days TO authenticated;
GRANT SELECT ON public.calendar_days TO anon;
GRANT ALL ON public.calendar_days TO service_role;

ALTER TABLE public.calendar_days ENABLE ROW LEVEL SECURITY;

CREATE POLICY "calendar_days readable by anyone signed in"
  ON public.calendar_days FOR SELECT
  TO authenticated
  USING (is_deleted = false);

CREATE POLICY "calendar_days readable anon"
  ON public.calendar_days FOR SELECT
  TO anon
  USING (is_deleted = false);

CREATE UNIQUE INDEX calendar_days_region_date_kind_uidx
  ON public.calendar_days (region_code, date, kind)
  WHERE is_deleted = false;

CREATE INDEX calendar_days_region_date_idx
  ON public.calendar_days (region_code, date)
  WHERE is_deleted = false;

CREATE TRIGGER calendar_days_touch
  BEFORE UPDATE ON public.calendar_days
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. family_settings — new columns for deterministic engine + holiday automation
ALTER TABLE public.family_settings
  ADD COLUMN IF NOT EXISTS region_code text NOT NULL DEFAULT 'DE-BY',
  ADD COLUMN IF NOT EXISTS ai_autofill_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS auto_holiday_day_type text NOT NULL DEFAULT 'holiday_home'
    CHECK (auto_holiday_day_type IN ('holiday_home','holiday_trip','holiday_transit'));

-- 3. planned_days — track whether day_type was set manually (must survive auto cron)
ALTER TABLE public.planned_days
  ADD COLUMN IF NOT EXISTS day_type_source text NOT NULL DEFAULT 'auto'
    CHECK (day_type_source IN ('auto','manual'));
