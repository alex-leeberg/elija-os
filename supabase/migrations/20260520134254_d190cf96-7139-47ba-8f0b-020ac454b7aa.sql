ALTER TABLE public.family_settings
ADD COLUMN IF NOT EXISTS kid_view_routine_display text NOT NULL DEFAULT 'unpack'
CHECK (kid_view_routine_display IN ('unpack', 'card'));