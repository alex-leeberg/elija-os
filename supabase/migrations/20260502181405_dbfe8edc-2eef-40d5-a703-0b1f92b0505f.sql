CREATE TABLE public.family_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  family_id UUID NOT NULL,
  occurred_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  event_type TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'system',
  severity TEXT NOT NULL DEFAULT 'info',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  related_id UUID,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT family_events_severity_check CHECK (severity IN ('info', 'notable', 'alert'))
);

CREATE INDEX idx_family_events_family_time
  ON public.family_events (family_id, occurred_at DESC);

CREATE INDEX idx_family_events_type
  ON public.family_events (family_id, event_type, occurred_at DESC);

ALTER TABLE public.family_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view family events"
  ON public.family_events
  FOR SELECT
  TO authenticated
  USING (public.is_family_member(family_id));

CREATE POLICY "Family managers can create family events"
  ON public.family_events
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_manage_family(family_id));
