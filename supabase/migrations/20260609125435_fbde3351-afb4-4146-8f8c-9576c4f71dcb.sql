DROP INDEX IF EXISTS public.calendar_days_region_date_kind_uidx;
ALTER TABLE public.calendar_days
  ADD CONSTRAINT calendar_days_region_date_kind_key
  UNIQUE (region_code, date, kind);