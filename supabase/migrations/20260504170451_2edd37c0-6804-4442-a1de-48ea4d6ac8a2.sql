
-- Phase 9.5 — Foundational identity & baseline ("The Norm")

-- 1) Calendar mode on family_settings
ALTER TABLE public.family_settings
  ADD COLUMN IF NOT EXISTS calendar_mode text NOT NULL DEFAULT 'home_base'
    CHECK (calendar_mode IN ('home_base', 'external_focus'));

-- 2) child_profiles (single row per family, but we model as table for history/extensibility)
CREATE TABLE IF NOT EXISTS public.child_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  display_name text NOT NULL DEFAULT 'Elija',
  pronouns text,
  date_of_birth date,
  diagnosis text,
  sensory_profile text,
  communication_style text,
  interests text,
  triggers text,
  calming_strategies text,
  rules_of_engagement text,
  freeform_notes text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  is_deleted boolean NOT NULL DEFAULT false,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS child_profiles_family_active_uniq
  ON public.child_profiles(family_id) WHERE is_deleted = false AND is_active = true;

ALTER TABLE public.child_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view child profiles"
  ON public.child_profiles FOR SELECT TO authenticated
  USING (is_family_member(family_id) AND is_deleted = false);
CREATE POLICY "Family managers can insert child profiles"
  ON public.child_profiles FOR INSERT TO authenticated
  WITH CHECK (can_manage_family(family_id));
CREATE POLICY "Family managers can update child profiles"
  ON public.child_profiles FOR UPDATE TO authenticated
  USING (can_manage_family(family_id))
  WITH CHECK (can_manage_family(family_id));

CREATE TRIGGER trg_child_profiles_updated_at
  BEFORE UPDATE ON public.child_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3) day_templates + day_template_blocks
CREATE TABLE IF NOT EXISTS public.day_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  name text NOT NULL,
  description text,
  -- comma-separated days the template applies to by default (e.g. "mon,tue,wed")
  default_weekdays text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  is_deleted boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.day_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view day templates"
  ON public.day_templates FOR SELECT TO authenticated
  USING (is_family_member(family_id) AND is_deleted = false);
CREATE POLICY "Family managers can insert day templates"
  ON public.day_templates FOR INSERT TO authenticated
  WITH CHECK (can_manage_family(family_id));
CREATE POLICY "Family managers can update day templates"
  ON public.day_templates FOR UPDATE TO authenticated
  USING (can_manage_family(family_id))
  WITH CHECK (can_manage_family(family_id));

CREATE TRIGGER trg_day_templates_updated_at
  BEFORE UPDATE ON public.day_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.day_template_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.day_templates(id) ON DELETE CASCADE,
  family_id uuid NOT NULL,
  position integer NOT NULL DEFAULT 0,
  start_time time NOT NULL,
  end_time time,
  title text NOT NULL,
  notes text,
  block_kind text NOT NULL DEFAULT 'routine'
    CHECK (block_kind IN ('routine','meal','transition','therapy','school','free','sleep','other')),
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS day_template_blocks_template_pos
  ON public.day_template_blocks(template_id, position) WHERE is_deleted = false;

ALTER TABLE public.day_template_blocks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view template blocks"
  ON public.day_template_blocks FOR SELECT TO authenticated
  USING (is_family_member(family_id) AND is_deleted = false);
CREATE POLICY "Family managers can insert template blocks"
  ON public.day_template_blocks FOR INSERT TO authenticated
  WITH CHECK (can_manage_family(family_id));
CREATE POLICY "Family managers can update template blocks"
  ON public.day_template_blocks FOR UPDATE TO authenticated
  USING (can_manage_family(family_id))
  WITH CHECK (can_manage_family(family_id));
CREATE POLICY "Family managers can delete template blocks"
  ON public.day_template_blocks FOR DELETE TO authenticated
  USING (can_manage_family(family_id));

CREATE TRIGGER trg_day_template_blocks_updated_at
  BEFORE UPDATE ON public.day_template_blocks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
