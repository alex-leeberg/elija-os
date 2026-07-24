ALTER TABLE public.unified_messages
  ADD COLUMN IF NOT EXISTS message_class text NOT NULL DEFAULT 'conversation'
    CHECK (message_class IN ('conversation','command','system_ack'));

CREATE INDEX IF NOT EXISTS idx_unified_messages_family_class_time
  ON public.unified_messages (family_id, message_class, occurred_at DESC);