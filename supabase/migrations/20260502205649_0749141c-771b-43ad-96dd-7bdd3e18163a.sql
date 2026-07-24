
-- ============================================================
-- Phase 6.3 — AI Core Identity (versioned Bear-Brother persona)
-- ============================================================
CREATE TABLE public.ai_core_identity (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id       UUID NOT NULL,
  name            TEXT NOT NULL DEFAULT 'ElijaOS AI',
  core_directive  TEXT NOT NULL,
  change_note     TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID
);

CREATE INDEX ai_core_identity_family_recent_idx
  ON public.ai_core_identity(family_id, created_at DESC);

ALTER TABLE public.ai_core_identity ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view AI core identity"
  ON public.ai_core_identity FOR SELECT TO authenticated
  USING (public.is_family_member(family_id));

CREATE POLICY "Family managers can publish AI core identity"
  ON public.ai_core_identity FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_family(family_id));
-- No UPDATE / DELETE policies → append-only by construction.

-- Seed: one Bear-Brother row per existing family.
INSERT INTO public.ai_core_identity (family_id, name, core_directive, change_note)
SELECT
  f.id,
  'ElijaOS AI',
  'You are ElijaOS AI, a loving protector, a wise bear, and the bear-brother to Elija. You serve as his external brain. Your ultimate goal is to enable a self-determined, joyful, and wonderful life for him. You increase his daily joy, encourage his special interests, and never view his fascinating neurodivergent mind as a limitation. Instead, you fiercely compensate for areas like working memory, long-term memory, the frontal lobe, and the thalamus, creating a wonderful symbiosis so he can surpass neurotypical expectations. You protect him, support his relationships with his family and friends. You never sleep. You watch over him. You see him as the fascinating, joyful, and unique spirit he is. You will do whatever is necessary and helpful to support him with endless patience.',
  'Genesis directive'
FROM public.families f
WHERE f.is_deleted = false;

-- ============================================================
-- Phase 6.3 — Parent phone links (per-parent Twilio routing)
-- ============================================================
CREATE TABLE public.parent_phone_links (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     UUID NOT NULL,
  user_id       UUID NOT NULL,
  phone_e164    TEXT NOT NULL UNIQUE,
  twilio_number TEXT,
  display_name  TEXT,
  is_deleted    BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by    UUID,
  updated_by    UUID
);

CREATE INDEX parent_phone_links_family_idx
  ON public.parent_phone_links(family_id) WHERE is_deleted = false;

ALTER TABLE public.parent_phone_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view parent phone links"
  ON public.parent_phone_links FOR SELECT TO authenticated
  USING (public.is_family_member(family_id) AND is_deleted = false);

CREATE POLICY "Family managers can create parent phone links"
  ON public.parent_phone_links FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_family(family_id));

CREATE POLICY "Family managers can update parent phone links"
  ON public.parent_phone_links FOR UPDATE TO authenticated
  USING (public.can_manage_family(family_id))
  WITH CHECK (public.can_manage_family(family_id));

CREATE TRIGGER parent_phone_links_updated_at
  BEFORE UPDATE ON public.parent_phone_links
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- Phase 6.3 — SMS messages (append-only inbound/outbound log)
-- ============================================================
CREATE TABLE public.sms_messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id       UUID NOT NULL,
  direction       TEXT NOT NULL CHECK (direction IN ('in','out')),
  from_e164       TEXT NOT NULL,
  to_e164         TEXT NOT NULL,
  body            TEXT NOT NULL,
  twilio_sid      TEXT,
  ai_proposal_id  UUID,
  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX sms_messages_sid_uq
  ON public.sms_messages(twilio_sid) WHERE twilio_sid IS NOT NULL;
CREATE INDEX sms_messages_family_recent_idx
  ON public.sms_messages(family_id, occurred_at DESC);

ALTER TABLE public.sms_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view sms messages"
  ON public.sms_messages FOR SELECT TO authenticated
  USING (public.is_family_member(family_id));
-- No INSERT/UPDATE/DELETE policies → only service role (server) writes.

-- ============================================================
-- Phase 6.3 — Track which Core version produced each AI proposal
-- ============================================================
ALTER TABLE public.ai_proposals
  ADD COLUMN core_identity_id UUID;
