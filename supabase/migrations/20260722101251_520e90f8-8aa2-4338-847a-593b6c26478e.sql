
CREATE TABLE public.wallet_ledger (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  family_id UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('topup','spend','refund','grant')),
  fish_delta INTEGER NOT NULL,
  cents_delta INTEGER NOT NULL,
  module_slug TEXT NULL,
  run_id UUID NULL,
  stripe_payment_intent_id TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT wallet_ledger_delta_sign CHECK (
    (kind IN ('topup','grant','refund') AND fish_delta >= 0)
    OR (kind = 'spend' AND fish_delta <= 0)
  )
);

CREATE INDEX wallet_ledger_family_created_idx
  ON public.wallet_ledger (family_id, created_at DESC);

CREATE UNIQUE INDEX wallet_ledger_stripe_pi_unique
  ON public.wallet_ledger (stripe_payment_intent_id)
  WHERE stripe_payment_intent_id IS NOT NULL;

GRANT SELECT, INSERT ON public.wallet_ledger TO authenticated;
GRANT ALL ON public.wallet_ledger TO service_role;

ALTER TABLE public.wallet_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family admins read own wallet ledger"
  ON public.wallet_ledger
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.family_id = wallet_ledger.family_id
        AND ur.role = 'admin'::app_role
    )
  );

CREATE POLICY "Family admins insert grants and refunds"
  ON public.wallet_ledger
  FOR INSERT
  TO authenticated
  WITH CHECK (
    kind IN ('grant','refund')
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.family_id = wallet_ledger.family_id
        AND ur.role = 'admin'::app_role
    )
  );

CREATE OR REPLACE VIEW public.wallet_balance
WITH (security_invoker = true)
AS
SELECT
  family_id,
  COALESCE(SUM(fish_delta), 0)::bigint AS fish_balance,
  COALESCE(SUM(cents_delta), 0)::bigint AS cents_balance,
  MAX(created_at) AS last_ledger_at
FROM public.wallet_ledger
GROUP BY family_id;

GRANT SELECT ON public.wallet_balance TO authenticated;
GRANT SELECT ON public.wallet_balance TO service_role;

ALTER TABLE public.family_settings
  ADD COLUMN IF NOT EXISTS wallet_fish_low_water_mark INTEGER NOT NULL DEFAULT 50;
