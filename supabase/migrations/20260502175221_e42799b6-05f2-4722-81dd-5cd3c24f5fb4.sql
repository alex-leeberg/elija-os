-- Phase 6.0: ai_proposals table — human-in-the-loop spine for AI-suggested mutations
CREATE TABLE public.ai_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  source text NOT NULL, -- 'admin_extract' | 'sms' | 'learning_engine'
  task text NOT NULL,   -- 'extract_concept_metadata' | 'interpret_evening_log' | ...
  target_type text NOT NULL, -- 'activity_concept' | 'planner_draft' | 'logbook_entry' | ...
  target_id uuid,
  input_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  proposed_patch jsonb NOT NULL DEFAULT '{}'::jsonb,
  rationale text,
  model text,
  status text NOT NULL DEFAULT 'pending', -- 'pending' | 'accepted' | 'partially_accepted' | 'rejected' | 'auto_applied'
  accepted_fields text[] NOT NULL DEFAULT '{}'::text[],
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  is_deleted boolean NOT NULL DEFAULT false
);

CREATE INDEX idx_ai_proposals_family_created ON public.ai_proposals (family_id, created_at DESC);
CREATE INDEX idx_ai_proposals_target ON public.ai_proposals (family_id, target_type, target_id);
CREATE INDEX idx_ai_proposals_status ON public.ai_proposals (family_id, status) WHERE is_deleted = false;

ALTER TABLE public.ai_proposals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view ai proposals"
  ON public.ai_proposals FOR SELECT
  TO authenticated
  USING (is_family_member(family_id) AND is_deleted = false);

CREATE POLICY "Family managers can create ai proposals"
  ON public.ai_proposals FOR INSERT
  TO authenticated
  WITH CHECK (can_manage_family(family_id));

CREATE POLICY "Family managers can update ai proposals"
  ON public.ai_proposals FOR UPDATE
  TO authenticated
  USING (can_manage_family(family_id))
  WITH CHECK (can_manage_family(family_id));