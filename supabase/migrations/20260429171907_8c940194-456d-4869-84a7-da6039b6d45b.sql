CREATE TABLE IF NOT EXISTS public.family_invites (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  family_id UUID NOT NULL,
  email TEXT NOT NULL,
  role public.app_role NOT NULL DEFAULT 'caregiver'::public.app_role,
  invited_by UUID NULL,
  accepted_by UUID NULL,
  accepted_at TIMESTAMP WITH TIME ZONE NULL,
  revoked_at TIMESTAMP WITH TIME ZONE NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID NULL,
  updated_by UUID NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT false
);

CREATE UNIQUE INDEX IF NOT EXISTS family_invites_active_email_unique
ON public.family_invites (family_id, lower(email))
WHERE is_deleted = false AND revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_family_invites_email_active
ON public.family_invites (lower(email))
WHERE is_deleted = false AND revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_family_invites_family
ON public.family_invites (family_id)
WHERE is_deleted = false;

ALTER TABLE public.family_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Family members can view family invites" ON public.family_invites;
CREATE POLICY "Family members can view family invites"
ON public.family_invites
FOR SELECT
TO authenticated
USING (public.is_family_member(family_id));

DROP POLICY IF EXISTS "Family admins can create family invites" ON public.family_invites;
CREATE POLICY "Family admins can create family invites"
ON public.family_invites
FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), family_id, 'admin'::public.app_role));

DROP POLICY IF EXISTS "Family admins can update family invites" ON public.family_invites;
CREATE POLICY "Family admins can update family invites"
ON public.family_invites
FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), family_id, 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), family_id, 'admin'::public.app_role));

DROP TRIGGER IF EXISTS update_family_invites_updated_at ON public.family_invites;
CREATE TRIGGER update_family_invites_updated_at
BEFORE UPDATE ON public.family_invites
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();