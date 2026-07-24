CREATE TABLE public.family_tag_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  tag_name text NOT NULL,
  lucide_icon text,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  CONSTRAINT family_tag_settings_unique UNIQUE (family_id, tag_name)
);

ALTER TABLE public.family_tag_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view tag settings"
ON public.family_tag_settings
FOR SELECT
TO authenticated
USING (is_family_member(family_id) AND is_deleted = false);

CREATE POLICY "Family managers can create tag settings"
ON public.family_tag_settings
FOR INSERT
TO authenticated
WITH CHECK (can_manage_family(family_id));

CREATE POLICY "Family managers can update tag settings"
ON public.family_tag_settings
FOR UPDATE
TO authenticated
USING (can_manage_family(family_id))
WITH CHECK (can_manage_family(family_id));

CREATE TRIGGER set_family_tag_settings_updated_at
BEFORE UPDATE ON public.family_tag_settings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_family_tag_settings_family ON public.family_tag_settings(family_id) WHERE is_deleted = false;