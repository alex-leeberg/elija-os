ALTER TABLE public.activity_concepts
ADD COLUMN default_estimated_duration_minutes integer NULL;

ALTER TABLE public.activity_concepts
ADD CONSTRAINT activity_concepts_default_est_dur_chk
CHECK (default_estimated_duration_minutes IS NULL OR (default_estimated_duration_minutes >= 0 AND default_estimated_duration_minutes <= 1440));