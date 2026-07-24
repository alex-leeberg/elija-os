ALTER TABLE public.family_settings
  ADD COLUMN IF NOT EXISTS night_mode_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS night_mode_type TEXT NOT NULL DEFAULT 'amber-lava',
  ADD COLUMN IF NOT EXISTS wake_up_time TEXT NOT NULL DEFAULT '06:30';