-- Phase 2: Time-based waterfall fields on planned_day_items
ALTER TABLE public.planned_day_items
  ADD COLUMN IF NOT EXISTS estimated_duration_minutes integer,
  ADD COLUMN IF NOT EXISTS start_time_is_fixed boolean NOT NULL DEFAULT false;

-- Back-fill: any row with an explicit start_time becomes a hard anchor.
UPDATE public.planned_day_items
   SET start_time_is_fixed = true
 WHERE start_time IS NOT NULL
   AND start_time_is_fixed = false;

-- Back-fill estimated_duration_minutes from min_duration_seconds when present
UPDATE public.planned_day_items
   SET estimated_duration_minutes = GREATEST(1, ROUND(min_duration_seconds::numeric / 60))
 WHERE estimated_duration_minutes IS NULL
   AND min_duration_seconds > 0;