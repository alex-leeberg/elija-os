CREATE TABLE IF NOT EXISTS public.saved_routines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  name text NOT NULL,
  symbol text NOT NULL DEFAULT '🌅',
  routine_color text NOT NULL DEFAULT 'blue' CHECK (routine_color IN ('blue','pink','mint','peach','lavender')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  is_deleted boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS saved_routines_family_idx ON public.saved_routines(family_id) WHERE is_deleted = false;

CREATE TABLE IF NOT EXISTS public.saved_routine_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  saved_routine_id uuid NOT NULL REFERENCES public.saved_routines(id) ON DELETE CASCADE,
  family_id uuid NOT NULL,
  position integer NOT NULL DEFAULT 0,
  concept_key text NOT NULL,
  label text NOT NULL,
  symbol text NOT NULL DEFAULT '□',
  day_segment text NOT NULL DEFAULT 'morning',
  min_duration_seconds integer NOT NULL DEFAULT 0,
  estimated_duration_minutes integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS saved_routine_items_routine_idx ON public.saved_routine_items(saved_routine_id, position);

ALTER TABLE public.saved_routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_routine_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "saved_routines_select_family"
  ON public.saved_routines FOR SELECT
  USING (public.is_family_member(family_id));

CREATE POLICY "saved_routines_insert_admin"
  ON public.saved_routines FOR INSERT
  WITH CHECK (public.can_manage_family(family_id));

CREATE POLICY "saved_routines_update_admin"
  ON public.saved_routines FOR UPDATE
  USING (public.can_manage_family(family_id))
  WITH CHECK (public.can_manage_family(family_id));

CREATE POLICY "saved_routines_delete_admin"
  ON public.saved_routines FOR DELETE
  USING (public.can_manage_family(family_id));

CREATE POLICY "saved_routine_items_select_family"
  ON public.saved_routine_items FOR SELECT
  USING (public.is_family_member(family_id));

CREATE POLICY "saved_routine_items_insert_admin"
  ON public.saved_routine_items FOR INSERT
  WITH CHECK (public.can_manage_family(family_id));

CREATE POLICY "saved_routine_items_update_admin"
  ON public.saved_routine_items FOR UPDATE
  USING (public.can_manage_family(family_id))
  WITH CHECK (public.can_manage_family(family_id));

CREATE POLICY "saved_routine_items_delete_admin"
  ON public.saved_routine_items FOR DELETE
  USING (public.can_manage_family(family_id));

CREATE TRIGGER saved_routines_updated_at
  BEFORE UPDATE ON public.saved_routines
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();