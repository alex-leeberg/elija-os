-- 1. Backfill: clear stored times on flexible rows so they become pure queue blocks.
UPDATE public.planned_day_items
SET start_time = NULL,
    end_time   = NULL
WHERE start_time_is_fixed = false
  AND (start_time IS NOT NULL OR end_time IS NOT NULL);

-- 2. Defensive clamp: any legacy 24:00 / >24:00 value gets nulled so the CHECK can land.
UPDATE public.planned_day_items
SET start_time = NULL
WHERE start_time IS NOT NULL AND start_time >= '24:00:00'::time;

UPDATE public.planned_day_items
SET end_time = NULL
WHERE end_time IS NOT NULL AND end_time >= '24:00:00'::time;

-- 3. Invariant: only fixed rows may persist a start_time.
ALTER TABLE public.planned_day_items
  DROP CONSTRAINT IF EXISTS planned_day_items_start_time_only_when_fixed;
ALTER TABLE public.planned_day_items
  ADD CONSTRAINT planned_day_items_start_time_only_when_fixed
  CHECK (start_time IS NULL OR start_time_is_fixed = true);

-- 4. Invariant: stored wall-clock times stay strictly below 24:00.
ALTER TABLE public.planned_day_items
  DROP CONSTRAINT IF EXISTS planned_day_items_start_time_below_24;
ALTER TABLE public.planned_day_items
  ADD CONSTRAINT planned_day_items_start_time_below_24
  CHECK (start_time IS NULL OR start_time < '24:00:00'::time);

ALTER TABLE public.planned_day_items
  DROP CONSTRAINT IF EXISTS planned_day_items_end_time_below_24;
ALTER TABLE public.planned_day_items
  ADD CONSTRAINT planned_day_items_end_time_below_24
  CHECK (end_time IS NULL OR end_time < '24:00:00'::time);

-- 5. Invariant: estimated duration, when set, must be positive.
ALTER TABLE public.planned_day_items
  DROP CONSTRAINT IF EXISTS planned_day_items_estimated_duration_positive;
ALTER TABLE public.planned_day_items
  ADD CONSTRAINT planned_day_items_estimated_duration_positive
  CHECK (estimated_duration_minutes IS NULL OR estimated_duration_minutes > 0);