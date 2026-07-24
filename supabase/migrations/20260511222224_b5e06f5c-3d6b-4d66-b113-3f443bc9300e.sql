ALTER TABLE public.saved_routines
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_saved_routines_family_active
  ON public.saved_routines (family_id) WHERE is_archived = false;