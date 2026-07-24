CREATE TABLE public.unified_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  user_id uuid NULL,
  sender_type text NOT NULL,
  source text NOT NULL,
  body text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  sms_message_id uuid NULL,
  ai_proposal_id uuid NULL,
  core_identity_id uuid NULL,
  in_reply_to_id uuid NULL,
  tool_calls jsonb NOT NULL DEFAULT '[]'::jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.unified_messages
  ADD CONSTRAINT unified_messages_sender_type_check
    CHECK (sender_type IN ('parent','ai','system')),
  ADD CONSTRAINT unified_messages_source_check
    CHECK (source IN ('web','sms','system')),
  ADD CONSTRAINT unified_messages_body_len_check
    CHECK (char_length(body) > 0 AND char_length(body) <= 8000);

CREATE INDEX idx_unified_messages_family_time
  ON public.unified_messages (family_id, occurred_at DESC);

CREATE UNIQUE INDEX uq_unified_messages_sms_message_id
  ON public.unified_messages (sms_message_id)
  WHERE sms_message_id IS NOT NULL;

ALTER TABLE public.unified_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view unified messages"
  ON public.unified_messages
  FOR SELECT
  TO authenticated
  USING (public.is_family_member(family_id));

ALTER PUBLICATION supabase_realtime ADD TABLE public.unified_messages;
ALTER TABLE public.unified_messages REPLICA IDENTITY FULL;

-- Backfill from sms_messages — DISTINCT ON to avoid duplicates from multi-match phone links
INSERT INTO public.unified_messages (
  family_id, user_id, sender_type, source, body, occurred_at,
  sms_message_id, ai_proposal_id, core_identity_id, metadata
)
SELECT DISTINCT ON (s.id)
  s.family_id,
  ppl.user_id,
  CASE WHEN s.direction = 'in' THEN 'parent' ELSE 'ai' END,
  'sms',
  s.body,
  s.occurred_at,
  s.id,
  s.ai_proposal_id,
  NULL,
  jsonb_build_object(
    'twilio_sid', s.twilio_sid,
    'from_e164', s.from_e164,
    'to_e164', s.to_e164,
    'display_name', ppl.display_name,
    'backfilled', true
  )
FROM public.sms_messages s
LEFT JOIN public.parent_phone_links ppl
  ON ppl.family_id = s.family_id
 AND ppl.phone_e164 = CASE WHEN s.direction = 'in' THEN s.from_e164 ELSE s.to_e164 END
 AND ppl.is_deleted = false
ORDER BY s.id, ppl.created_at ASC NULLS LAST
ON CONFLICT (sms_message_id) WHERE sms_message_id IS NOT NULL DO NOTHING;