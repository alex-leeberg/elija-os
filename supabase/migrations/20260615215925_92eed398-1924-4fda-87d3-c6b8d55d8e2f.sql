CREATE TABLE public.life_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  child_id uuid REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  occurred_on date NOT NULL,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  is_deleted boolean NOT NULL DEFAULT false
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.life_events TO authenticated;
GRANT ALL ON public.life_events TO service_role;

ALTER TABLE public.life_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "life_events_select_family" ON public.life_events
  FOR SELECT TO authenticated
  USING (family_id IN (SELECT family_id FROM public.caregiver_profiles WHERE user_id = auth.uid()));

CREATE POLICY "life_events_insert_family" ON public.life_events
  FOR INSERT TO authenticated
  WITH CHECK (family_id IN (SELECT family_id FROM public.caregiver_profiles WHERE user_id = auth.uid()));

CREATE POLICY "life_events_update_family" ON public.life_events
  FOR UPDATE TO authenticated
  USING (family_id IN (SELECT family_id FROM public.caregiver_profiles WHERE user_id = auth.uid()))
  WITH CHECK (family_id IN (SELECT family_id FROM public.caregiver_profiles WHERE user_id = auth.uid()));

CREATE POLICY "life_events_delete_family" ON public.life_events
  FOR DELETE TO authenticated
  USING (family_id IN (SELECT family_id FROM public.caregiver_profiles WHERE user_id = auth.uid()));

CREATE INDEX life_events_family_date_idx ON public.life_events (family_id, occurred_on) WHERE is_deleted = false;

CREATE TRIGGER life_events_set_updated_at
  BEFORE UPDATE ON public.life_events
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();