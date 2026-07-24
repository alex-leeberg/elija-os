
CREATE TABLE public.tracked_metric_cadence (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  metric_key TEXT NOT NULL UNIQUE,
  cadence_days INTEGER NOT NULL CHECK (cadence_days >= 1 AND cadence_days <= 365),
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.tracked_metric_cadence ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view tracked metric cadence"
ON public.tracked_metric_cadence
FOR SELECT
TO authenticated
USING (true);

CREATE TRIGGER update_tracked_metric_cadence_updated_at
BEFORE UPDATE ON public.tracked_metric_cadence
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.tracked_metric_cadence (metric_key, cadence_days, enabled)
VALUES ('weight', 3, true)
ON CONFLICT (metric_key) DO NOTHING;
