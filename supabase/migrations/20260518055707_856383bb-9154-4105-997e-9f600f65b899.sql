ALTER TABLE public.family_settings
  ADD COLUMN IF NOT EXISTS nightly_hr_watchdog_enabled boolean NOT NULL DEFAULT false;