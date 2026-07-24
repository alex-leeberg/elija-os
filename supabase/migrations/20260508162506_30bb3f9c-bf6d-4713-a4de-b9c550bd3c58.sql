ALTER TABLE public.daily_metric_entries ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false;
ALTER TABLE public.nutrition_log_entries ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false;
ALTER TABLE public.health_observations ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_daily_metric_entries_archived ON public.daily_metric_entries(family_id, entry_date) WHERE is_archived = false AND is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_nutrition_log_entries_archived ON public.nutrition_log_entries(family_id, log_date) WHERE is_archived = false AND is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_health_observations_archived ON public.health_observations(family_id, observed_at) WHERE is_archived = false AND is_deleted = false;