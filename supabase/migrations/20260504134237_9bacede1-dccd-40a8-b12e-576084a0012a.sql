-- Enable scheduling extensions
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Phase 8.4: Future Timeline Items
CREATE TABLE public.future_timeline_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  title text NOT NULL,
  notes text,
  kind text NOT NULL DEFAULT 'todo' CHECK (kind IN ('todo','appointment','reminder','milestone')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  due_date date,
  due_time time,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed','cancelled')),
  completed_at timestamptz,
  completed_by uuid,
  related_table text,
  related_id uuid,
  tags text[] NOT NULL DEFAULT '{}'::text[],
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid
);

CREATE INDEX idx_future_items_family_due
  ON public.future_timeline_items (family_id, due_date NULLS LAST, priority)
  WHERE is_deleted = false AND status IN ('pending','in_progress');

CREATE INDEX idx_future_items_family_status
  ON public.future_timeline_items (family_id, status, due_date)
  WHERE is_deleted = false;

ALTER TABLE public.future_timeline_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view future items"
  ON public.future_timeline_items
  FOR SELECT TO authenticated
  USING (public.is_family_member(family_id));

CREATE POLICY "Caregivers can insert future items"
  ON public.future_timeline_items
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_family(family_id));

CREATE POLICY "Caregivers can update future items"
  ON public.future_timeline_items
  FOR UPDATE TO authenticated
  USING (public.can_manage_family(family_id))
  WITH CHECK (public.can_manage_family(family_id));

CREATE POLICY "Caregivers can delete future items"
  ON public.future_timeline_items
  FOR DELETE TO authenticated
  USING (public.can_manage_family(family_id));

CREATE TRIGGER trg_future_items_updated_at
  BEFORE UPDATE ON public.future_timeline_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();