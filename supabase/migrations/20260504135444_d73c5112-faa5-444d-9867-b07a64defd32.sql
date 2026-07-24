-- Phase 8.5 — Family settings (Google Drive OCR pipeline configuration)

CREATE TABLE IF NOT EXISTS public.family_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL UNIQUE,
  drive_inbox_folder_id text,
  drive_processed_folder_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false
);

ALTER TABLE public.family_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view settings"
  ON public.family_settings FOR SELECT TO authenticated
  USING (public.is_family_member(family_id) AND is_deleted = false);

CREATE POLICY "Family managers can insert settings"
  ON public.family_settings FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_family(family_id));

CREATE POLICY "Family managers can update settings"
  ON public.family_settings FOR UPDATE TO authenticated
  USING (public.can_manage_family(family_id))
  WITH CHECK (public.can_manage_family(family_id));

CREATE TRIGGER trg_family_settings_touch
  BEFORE UPDATE ON public.family_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Track OCR pipeline runs for idempotency / debugging.
CREATE TABLE IF NOT EXISTS public.drive_ingest_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  drive_file_id text NOT NULL,
  drive_file_name text,
  status text NOT NULL DEFAULT 'pending',
  document_id uuid,
  error text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, drive_file_id)
);

CREATE INDEX IF NOT EXISTS idx_drive_ingest_family ON public.drive_ingest_log (family_id, created_at DESC);

ALTER TABLE public.drive_ingest_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view drive ingest log"
  ON public.drive_ingest_log FOR SELECT TO authenticated
  USING (public.is_family_member(family_id));
