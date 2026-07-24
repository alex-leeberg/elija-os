
-- Phase 1+4+5: Medical workflow extensions
ALTER TABLE public.future_timeline_items
  ADD COLUMN IF NOT EXISTS source_document_id uuid REFERENCES public.documents_registry(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ai_draft text,
  ADD COLUMN IF NOT EXISTS ai_draft_generated_at timestamptz,
  ADD COLUMN IF NOT EXISTS ai_draft_model text,
  ADD COLUMN IF NOT EXISTS resolution_storage_path text,
  ADD COLUMN IF NOT EXISTS resolution_uploaded_at timestamptz,
  ADD COLUMN IF NOT EXISTS reminder_web_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS reminder_sms_sent_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_future_items_family_doc
  ON public.future_timeline_items(family_id, source_document_id)
  WHERE is_deleted = false AND source_document_id IS NOT NULL;

-- Backfill source_document_id from existing metadata.source_document_id
UPDATE public.future_timeline_items
SET source_document_id = (metadata->>'source_document_id')::uuid
WHERE source_document_id IS NULL
  AND metadata ? 'source_document_id'
  AND (metadata->>'source_document_id') ~ '^[0-9a-f-]{36}$';

ALTER TABLE public.family_settings
  ADD COLUMN IF NOT EXISTS proactive_prep_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS proactive_prep_lead_days integer NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS system_output_language text NOT NULL DEFAULT 'de',
  ADD COLUMN IF NOT EXISTS reminder_web_days_before integer NOT NULL DEFAULT 7,
  ADD COLUMN IF NOT EXISTS reminder_sms_days_before integer NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS bear_unread_at timestamptz;
