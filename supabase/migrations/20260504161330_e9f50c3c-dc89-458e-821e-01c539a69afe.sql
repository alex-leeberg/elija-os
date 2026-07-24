
-- =========================================================================
-- Phase 9.1 — Caregiver profiles & agent directives
-- =========================================================================

CREATE TABLE public.caregiver_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  user_id UUID,
  linked_phone_id UUID REFERENCES public.parent_phone_links(id) ON DELETE SET NULL,
  role TEXT NOT NULL DEFAULT 'caregiver' CHECK (role IN ('father','mother','caregiver','other')),
  display_name TEXT NOT NULL,
  pronouns TEXT,
  timezone TEXT NOT NULL DEFAULT 'Europe/Berlin',
  quiet_hours_start TIME DEFAULT '22:00',
  quiet_hours_end TIME DEFAULT '07:00',
  preferred_channel TEXT NOT NULL DEFAULT 'either' CHECK (preferred_channel IN ('web','sms','either')),
  preferred_language TEXT NOT NULL DEFAULT 'de' CHECK (preferred_language IN ('de','en')),
  comm_style TEXT,
  responsibilities TEXT[] NOT NULL DEFAULT '{}',
  goals TEXT,
  escalation_priority INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  updated_by UUID
);
CREATE INDEX idx_caregiver_profiles_family ON public.caregiver_profiles(family_id) WHERE is_deleted = false;
CREATE INDEX idx_caregiver_profiles_phone ON public.caregiver_profiles(linked_phone_id) WHERE is_deleted = false;
CREATE INDEX idx_caregiver_profiles_user ON public.caregiver_profiles(user_id) WHERE is_deleted = false;

ALTER TABLE public.caregiver_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Family members can view caregiver profiles" ON public.caregiver_profiles
  FOR SELECT TO authenticated
  USING (is_family_member(family_id) AND is_deleted = false);
CREATE POLICY "Family managers can insert caregiver profiles" ON public.caregiver_profiles
  FOR INSERT TO authenticated WITH CHECK (can_manage_family(family_id));
CREATE POLICY "Family managers can update caregiver profiles" ON public.caregiver_profiles
  FOR UPDATE TO authenticated USING (can_manage_family(family_id)) WITH CHECK (can_manage_family(family_id));

CREATE TRIGGER caregiver_profiles_updated_at
  BEFORE UPDATE ON public.caregiver_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- -------------------------------------------------------------------------

CREATE TABLE public.agent_directives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  directive_key TEXT NOT NULL,
  body TEXT NOT NULL,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  updated_by UUID,
  UNIQUE (family_id, directive_key)
);
CREATE INDEX idx_agent_directives_family ON public.agent_directives(family_id) WHERE is_deleted = false AND is_active = true;

ALTER TABLE public.agent_directives ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Family members can view agent directives" ON public.agent_directives
  FOR SELECT TO authenticated
  USING (is_family_member(family_id) AND is_deleted = false);
CREATE POLICY "Family managers can insert agent directives" ON public.agent_directives
  FOR INSERT TO authenticated WITH CHECK (can_manage_family(family_id));
CREATE POLICY "Family managers can update agent directives" ON public.agent_directives
  FOR UPDATE TO authenticated USING (can_manage_family(family_id)) WITH CHECK (can_manage_family(family_id));

CREATE TRIGGER agent_directives_updated_at
  BEFORE UPDATE ON public.agent_directives
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =========================================================================
-- Phase 9.2 — Heartbeat brain tables
-- =========================================================================

CREATE TABLE public.agent_thoughts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  trigger TEXT NOT NULL CHECK (trigger IN ('scheduled','event','manual')),
  event_type TEXT,
  summary TEXT,
  decisions JSONB NOT NULL DEFAULT '[]'::jsonb,
  skipped JSONB NOT NULL DEFAULT '[]'::jsonb,
  tool_calls JSONB NOT NULL DEFAULT '[]'::jsonb,
  context_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  prompt_hash TEXT,
  model TEXT,
  latency_ms INTEGER,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','throttled','error')),
  error TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_agent_thoughts_family_time ON public.agent_thoughts(family_id, occurred_at DESC);

ALTER TABLE public.agent_thoughts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Family members can view agent thoughts" ON public.agent_thoughts
  FOR SELECT TO authenticated USING (is_family_member(family_id));

-- -------------------------------------------------------------------------

CREATE TABLE public.agent_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  caregiver_profile_id UUID REFERENCES public.caregiver_profiles(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('web','sms')),
  urgency TEXT NOT NULL DEFAULT 'medium' CHECK (urgency IN ('low','medium','high','critical')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  deeplink TEXT,
  dedupe_key TEXT,
  thought_id UUID REFERENCES public.agent_thoughts(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','delivered','acknowledged','failed','suppressed')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  sent_at TIMESTAMPTZ,
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_agent_notifications_family_time ON public.agent_notifications(family_id, created_at DESC);
CREATE INDEX idx_agent_notifications_dedupe ON public.agent_notifications(family_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX idx_agent_notifications_status ON public.agent_notifications(family_id, status);

ALTER TABLE public.agent_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Family members can view agent notifications" ON public.agent_notifications
  FOR SELECT TO authenticated USING (is_family_member(family_id));
CREATE POLICY "Family managers can update agent notifications" ON public.agent_notifications
  FOR UPDATE TO authenticated USING (can_manage_family(family_id)) WITH CHECK (can_manage_family(family_id));

-- -------------------------------------------------------------------------

CREATE TABLE public.suggested_activity_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  position SMALLINT NOT NULL CHECK (position BETWEEN 0 AND 9),
  activity_concept_id UUID REFERENCES public.activity_concepts(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  rationale TEXT,
  bridge_from_interest TEXT,
  confidence NUMERIC(3,2),
  source_memory_ids UUID[] NOT NULL DEFAULT '{}',
  thought_id UUID REFERENCES public.agent_thoughts(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','accepted','snoozed','dismissed','expired')),
  valid_until TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  served_at TIMESTAMPTZ,
  acted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_suggested_queue_active ON public.suggested_activity_queue(family_id, position)
  WHERE status = 'active';
CREATE INDEX idx_suggested_queue_family_time ON public.suggested_activity_queue(family_id, created_at DESC);

ALTER TABLE public.suggested_activity_queue ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Family members can view suggested queue" ON public.suggested_activity_queue
  FOR SELECT TO authenticated USING (is_family_member(family_id));
CREATE POLICY "Family managers can update suggested queue" ON public.suggested_activity_queue
  FOR UPDATE TO authenticated USING (can_manage_family(family_id)) WITH CHECK (can_manage_family(family_id));

CREATE TRIGGER suggested_queue_updated_at
  BEFORE UPDATE ON public.suggested_activity_queue
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =========================================================================
-- family_settings throttle
-- =========================================================================

ALTER TABLE public.family_settings
  ADD COLUMN IF NOT EXISTS heartbeat_interval_minutes INTEGER NOT NULL DEFAULT 60
    CHECK (heartbeat_interval_minutes BETWEEN 5 AND 720);
