-- =============================================================================
-- Elija OS — Consolidated Open-Source Core Schema (AGPL-3.0)
-- Generated directly from canonical core schema; excludes marketing/billing/demo.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. PostgreSQL Enums
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM ('admin', 'caregiver', 'viewer');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'symbol_content_type') THEN
    CREATE TYPE public.symbol_content_type AS ENUM ('ai_based', 'personal_photo', 'mixed');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'symbol_render_style') THEN
    CREATE TYPE public.symbol_render_style AS ENUM ('vector', 'photo');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'symbol_set_visibility') THEN
    CREATE TYPE public.symbol_set_visibility AS ENUM ('official', 'community', 'private');
  END IF;
END $$;

-- 2. Core Tables (topologically ordered by foreign keys)
CREATE TABLE IF NOT EXISTS public.calendar_days (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  region_code text NOT NULL,
  date date NOT NULL,
  kind text NOT NULL,
  name text,
  source text NOT NULL DEFAULT 'openholidaysapi'::text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  fetched_at timestamp with time zone NOT NULL DEFAULT now(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  CONSTRAINT calendar_days_pkey PRIMARY KEY (id),
  CONSTRAINT calendar_days_region_date_kind_key UNIQUE (region_code, date, kind)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.calendar_days TO authenticated;
GRANT ALL ON public.calendar_days TO service_role;
ALTER TABLE public.calendar_days ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.caregiver_profiles (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  user_id uuid,
  linked_phone_id uuid,
  role text NOT NULL DEFAULT 'caregiver'::text,
  display_name text NOT NULL,
  pronouns text,
  timezone text NOT NULL DEFAULT 'Europe/Berlin'::text,
  quiet_hours_start time without time zone DEFAULT '22:00:00'::time without time zone,
  quiet_hours_end time without time zone DEFAULT '07:00:00'::time without time zone,
  preferred_channel text NOT NULL DEFAULT 'either'::text,
  preferred_language text NOT NULL DEFAULT 'de'::text,
  comm_style text,
  responsibilities text[] NOT NULL DEFAULT '{}'::text[],
  goals text,
  escalation_priority integer NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  is_deleted boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  relationship_to_child text,
  reminder_prefs jsonb NOT NULL DEFAULT '{"opt_out_level1": false, "opt_out_level2": false, "opt_out_level3": false, "level1_web_time": "21:00", "level2_sms_time": "10:00"}'::jsonb,
  deleted_at timestamp with time zone,
  emergency_contact_enc bytea,
  CONSTRAINT caregiver_profiles_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.caregiver_profiles TO authenticated;
GRANT ALL ON public.caregiver_profiles TO service_role;
ALTER TABLE public.caregiver_profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.child_profiles (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  display_name text NOT NULL DEFAULT 'Elija'::text,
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
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  biological_sex text,
  deleted_at timestamp with time zone,
  photo_path text,
  CONSTRAINT child_profiles_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.child_profiles TO authenticated;
GRANT ALL ON public.child_profiles TO service_role;
ALTER TABLE public.child_profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.concept_registry (
concept_key text NOT NULL,
  label_de text NOT NULL,
  label_en text NOT NULL,
  tags text[] NOT NULL DEFAULT '{}'::text[],
  is_canonical boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  origin_family_id uuid,
  default_energy_impact text,
  default_energy_delta numeric,
  retired_at timestamp with time zone,
  default_child_choice boolean NOT NULL DEFAULT false,
  default_autolog_kind text,
  default_child_choice_mode text NOT NULL DEFAULT 'flexible'::text,
  default_flow_choice boolean NOT NULL DEFAULT false,
  focus_icon text,
  CONSTRAINT concept_registry_pkey PRIMARY KEY (concept_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.concept_registry TO authenticated;
GRANT ALL ON public.concept_registry TO service_role;
ALTER TABLE public.concept_registry ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.day_templates (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  name text NOT NULL,
  description text,
  default_weekdays text NOT NULL DEFAULT ''::text,
  is_active boolean NOT NULL DEFAULT true,
  is_deleted boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid,
  updated_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  applies_on_vacation boolean NOT NULL DEFAULT false,
  day_type text NOT NULL DEFAULT 'standard'::text,
  deleted_at timestamp with time zone,
  CONSTRAINT day_templates_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.day_templates TO authenticated;
GRANT ALL ON public.day_templates TO service_role;
ALTER TABLE public.day_templates ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.family_events (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  occurred_at timestamp with time zone NOT NULL DEFAULT now(),
  event_type text NOT NULL,
  source text NOT NULL DEFAULT 'system'::text,
  severity text NOT NULL DEFAULT 'info'::text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  related_id uuid,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  deleted_at timestamp with time zone,
  CONSTRAINT family_events_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_events TO authenticated;
GRANT ALL ON public.family_events TO service_role;
ALTER TABLE public.family_events ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.family_invites (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  email text NOT NULL,
  role app_role NOT NULL DEFAULT 'caregiver'::app_role,
  invited_by uuid,
  accepted_by uuid,
  accepted_at timestamp with time zone,
  revoked_at timestamp with time zone,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  CONSTRAINT family_invites_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_invites TO authenticated;
GRANT ALL ON public.family_invites TO service_role;
ALTER TABLE public.family_invites ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.kid_ui_nudges (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  scheduled_for timestamp with time zone NOT NULL,
  nudge_type text NOT NULL DEFAULT 'gentle'::text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  dispatched_at timestamp with time zone,
  acknowledged_at timestamp with time zone,
  created_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  deleted_at timestamp with time zone,
  CONSTRAINT kid_ui_nudges_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kid_ui_nudges TO authenticated;
GRANT ALL ON public.kid_ui_nudges TO service_role;
ALTER TABLE public.kid_ui_nudges ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.locations (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  label text NOT NULL,
  zone text NOT NULL,
  short_code smallint NOT NULL,
  sort_order smallint NOT NULL DEFAULT 0,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  deleted_at timestamp with time zone,
  CONSTRAINT locations_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.locations TO authenticated;
GRANT ALL ON public.locations TO service_role;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.planned_days (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  plan_date date NOT NULL,
  status text NOT NULL DEFAULT 'draft'::text,
  template_id uuid,
  source text NOT NULL DEFAULT 'manual'::text,
  model text,
  prompt_hash text,
  generated_at timestamp with time zone,
  generated_by uuid,
  is_locked boolean NOT NULL DEFAULT false,
  is_deleted boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  day_type text NOT NULL DEFAULT 'standard'::text,
  cleared_at timestamp with time zone,
  day_type_source text NOT NULL DEFAULT 'auto'::text,
  deleted_at timestamp with time zone,
  energy_manual_level smallint,
  energy_manual_set_at timestamp with time zone,
  flow_revision bigint NOT NULL DEFAULT 0,
  CONSTRAINT planned_days_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.planned_days TO authenticated;
GRANT ALL ON public.planned_days TO service_role;
ALTER TABLE public.planned_days ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.saved_routines (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  name text NOT NULL,
  symbol text NOT NULL DEFAULT '🌅'::text,
  routine_color text NOT NULL DEFAULT 'blue'::text,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  is_deleted boolean NOT NULL DEFAULT false,
  is_archived boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  source_locale text NOT NULL DEFAULT 'de'::text,
  CONSTRAINT saved_routines_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_routines TO authenticated;
GRANT ALL ON public.saved_routines TO service_role;
ALTER TABLE public.saved_routines ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.special_interests (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  tag text NOT NULL,
  intensity integer NOT NULL DEFAULT 3,
  started_at timestamp with time zone NOT NULL DEFAULT now(),
  faded_at timestamp with time zone,
  source text NOT NULL DEFAULT 'manual'::text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  deleted_at timestamp with time zone,
  slug text,
  CONSTRAINT special_interests_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.special_interests TO authenticated;
GRANT ALL ON public.special_interests TO service_role;
ALTER TABLE public.special_interests ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.symbol_batch_jobs (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  set_id uuid NOT NULL,
  created_by uuid NOT NULL,
  admin_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  model_key text NOT NULL,
  price_fish integer NOT NULL DEFAULT 1,
  concept_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  done_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  failed jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'running'::text,
  error text,
  current_concept_id uuid,
  lease_until timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  talk_payload jsonb,
  CONSTRAINT symbol_batch_jobs_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.symbol_batch_jobs TO authenticated;
GRANT ALL ON public.symbol_batch_jobs TO service_role;
ALTER TABLE public.symbol_batch_jobs ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.unified_messages (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  user_id uuid,
  sender_type text NOT NULL,
  source text NOT NULL,
  body text NOT NULL,
  occurred_at timestamp with time zone NOT NULL DEFAULT now(),
  sms_message_id uuid,
  ai_proposal_id uuid,
  core_identity_id uuid,
  in_reply_to_id uuid,
  tool_calls jsonb NOT NULL DEFAULT '[]'::jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  message_class text NOT NULL DEFAULT 'conversation'::text,
  deleted_at timestamp with time zone,
  CONSTRAINT unified_messages_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.unified_messages TO authenticated;
GRANT ALL ON public.unified_messages TO service_role;
ALTER TABLE public.unified_messages ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.voice_clips (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  phrase_key text NOT NULL,
  locale text NOT NULL,
  speaker text NOT NULL,
  voice_id text NOT NULL,
  spoken_text text NOT NULL,
  storage_path text NOT NULL,
  concept_id uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  last_used_at timestamp with time zone,
  CONSTRAINT voice_clips_pkey PRIMARY KEY (id),
  CONSTRAINT voice_clips_unique_phrase UNIQUE (family_id, phrase_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.voice_clips TO authenticated;
GRANT ALL ON public.voice_clips TO service_role;
ALTER TABLE public.voice_clips ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.voice_events (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  device_id text NOT NULL,
  device_label text,
  view text NOT NULL DEFAULT 'parent'::text,
  kind text NOT NULL,
  source text,
  trigger text,
  author_user_id uuid,
  item_id uuid,
  text text,
  outcome text NOT NULL,
  reason text,
  occurred_at timestamp with time zone NOT NULL DEFAULT now(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  client_event_id uuid,
  origin text,
  targets text[],
  CONSTRAINT voice_events_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.voice_events TO authenticated;
GRANT ALL ON public.voice_events TO service_role;
ALTER TABLE public.voice_events ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.agent_notifications (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  caregiver_profile_id uuid,
  channel text NOT NULL,
  urgency text NOT NULL DEFAULT 'medium'::text,
  title text NOT NULL,
  body text NOT NULL,
  deeplink text,
  dedupe_key text,
  thought_id uuid,
  status text NOT NULL DEFAULT 'queued'::text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  sent_at timestamp with time zone,
  acknowledged_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  deleted_at timestamp with time zone,
  CONSTRAINT agent_notifications_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_notifications TO authenticated;
GRANT ALL ON public.agent_notifications TO service_role;
ALTER TABLE public.agent_notifications ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.day_template_snapshots (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  template_id uuid NOT NULL,
  reason text NOT NULL,
  item_count integer NOT NULL DEFAULT 0,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT day_template_snapshots_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.day_template_snapshots TO authenticated;
GRANT ALL ON public.day_template_snapshots TO service_role;
ALTER TABLE public.day_template_snapshots ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.template_auto_updates (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  template_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'applied'::text,
  mode text NOT NULL,
  days_seen integer NOT NULL DEFAULT 0,
  removed jsonb NOT NULL DEFAULT '[]'::jsonb,
  added jsonb NOT NULL DEFAULT '[]'::jsonb,
  moved jsonb NOT NULL DEFAULT '[]'::jsonb,
  seen_at timestamp with time zone,
  reverted_at timestamp with time zone,
  reverted_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  proposal jsonb,
  demo_example jsonb,
  CONSTRAINT template_auto_updates_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.template_auto_updates TO authenticated;
GRANT ALL ON public.template_auto_updates TO service_role;
ALTER TABLE public.template_auto_updates ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.day_flow_events (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  planned_day_id uuid NOT NULL,
  sequence_no bigint NOT NULL,
  revision bigint NOT NULL,
  event_type text NOT NULL,
  item_id uuid,
  related_item_id uuid,
  episode_id uuid,
  idempotency_key text NOT NULL,
  label_snapshot text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamp with time zone NOT NULL DEFAULT now(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  CONSTRAINT day_flow_events_pkey PRIMARY KEY (id),
  CONSTRAINT day_flow_events_idempotency_unique UNIQUE (family_id, idempotency_key, event_type)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.day_flow_events TO authenticated;
GRANT ALL ON public.day_flow_events TO service_role;
ALTER TABLE public.day_flow_events ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.planned_day_items (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  planned_day_id uuid,
  family_id uuid NOT NULL,
  "position" integer NOT NULL DEFAULT 0,
  day_segment text NOT NULL DEFAULT 'morning'::text,
  start_time time without time zone,
  end_time time without time zone,
  activity_concept_id uuid,
  concept_key text,
  label text NOT NULL,
  symbol text,
  min_duration_seconds integer NOT NULL DEFAULT 0,
  cognitive_load smallint,
  location_id uuid,
  ai_rationale text,
  source text NOT NULL DEFAULT 'ai'::text,
  is_locked boolean NOT NULL DEFAULT false,
  is_deleted boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  completed_at timestamp with time zone,
  completed_by uuid,
  estimated_duration_minutes integer,
  start_time_is_fixed boolean NOT NULL DEFAULT false,
  parent_item_id uuid,
  is_routine boolean NOT NULL DEFAULT false,
  routine_color text,
  template_id uuid,
  deletion_reason text,
  deleted_at timestamp with time zone,
  energy_delta smallint,
  child_vetoed_at timestamp with time zone,
  saved_routine_id uuid,
  energy_step_v2 text,
  afterglow_tendency text,
  start_feel text,
  after_battery text,
  afterglow_override text,
  CONSTRAINT planned_day_items_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.planned_day_items TO authenticated;
GRANT ALL ON public.planned_day_items TO service_role;
ALTER TABLE public.planned_day_items ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.saved_routine_items (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  saved_routine_id uuid NOT NULL,
  family_id uuid NOT NULL,
  "position" integer NOT NULL DEFAULT 0,
  concept_key text NOT NULL,
  label text NOT NULL,
  symbol text NOT NULL DEFAULT '□'::text,
  day_segment text NOT NULL DEFAULT 'morning'::text,
  min_duration_seconds integer NOT NULL DEFAULT 0,
  estimated_duration_minutes integer,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  deleted_at timestamp with time zone,
  source_locale text NOT NULL DEFAULT 'de'::text,
  CONSTRAINT saved_routine_items_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_routine_items TO authenticated;
GRANT ALL ON public.saved_routine_items TO service_role;
ALTER TABLE public.saved_routine_items ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.activity_concepts (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  concept_key text NOT NULL,
  label text NOT NULL,
  category text,
  default_min_duration_seconds integer NOT NULL DEFAULT 0,
  default_safe_space boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  parent_concept_id uuid,
  activity_prompt text,
  tags text[] NOT NULL DEFAULT '{}'::text[],
  priority integer NOT NULL DEFAULT 0,
  location text,
  cognitive_load text,
  behavior_notes text,
  location_id uuid,
  energy_impact text,
  hyperfocus_risk boolean NOT NULL DEFAULT false,
  requires_transition_support boolean NOT NULL DEFAULT false,
  cognitive_load_int smallint,
  default_estimated_duration_minutes integer,
  color text,
  deleted_at timestamp with time zone,
  energy_delta smallint,
  field_overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
  child_choice_released boolean,
  voice_state text NOT NULL DEFAULT 'missing'::text,
  voice_label text,
  step_position smallint,
  micro_steps_mode text NOT NULL DEFAULT 'off'::text,
  micro_step_seconds integer,
  micro_steps_hands_off boolean NOT NULL DEFAULT false,
  autolog_kind text,
  autolog_enabled boolean NOT NULL DEFAULT true,
  autolog_prompt_key text,
  child_choice_mode text NOT NULL DEFAULT 'flexible'::text,
  demand_level text,
  demand_needs_review boolean NOT NULL DEFAULT false,
  flow_choice_released boolean,
  energy_step_v2 text,
  afterglow_tendency text,
  energy_model_v2_needs_review boolean NOT NULL DEFAULT false,
  start_feel text,
  after_battery text,
  afterglow_override text,
  two_axis_review_reason text,
  version integer NOT NULL DEFAULT 1,
  source_locale text NOT NULL DEFAULT 'de'::text,
  is_bedtime boolean,
  focus_icon text,
  CONSTRAINT activity_concepts_pkey PRIMARY KEY (id),
  CONSTRAINT activity_concepts_family_id_concept_key_key UNIQUE (family_id, concept_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.activity_concepts TO authenticated;
GRANT ALL ON public.activity_concepts TO service_role;
ALTER TABLE public.activity_concepts ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.audit_events (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  actor_user_id uuid,
  action text NOT NULL,
  entity_table text NOT NULL,
  entity_id uuid,
  before jsonb,
  after jsonb,
  occurred_at timestamp with time zone NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  deleted_at timestamp with time zone,
  CONSTRAINT audit_events_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.audit_events TO authenticated;
GRANT ALL ON public.audit_events TO service_role;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.child_choice_stats (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  activity_concept_id uuid NOT NULL,
  chosen_count integer NOT NULL DEFAULT 0,
  veto_count integer NOT NULL DEFAULT 0,
  last_chosen_at timestamp with time zone,
  last_veto_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT child_choice_stats_pkey PRIMARY KEY (id),
  CONSTRAINT child_choice_stats_family_id_activity_concept_id_key UNIQUE (family_id, activity_concept_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.child_choice_stats TO authenticated;
GRANT ALL ON public.child_choice_stats TO service_role;
ALTER TABLE public.child_choice_stats ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.content_translations (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  field text NOT NULL,
  locale text NOT NULL,
  text text NOT NULL,
  source_hash text NOT NULL,
  status text NOT NULL DEFAULT 'auto'::text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT content_translations_pkey PRIMARY KEY (id),
  CONSTRAINT content_translations_family_unique UNIQUE NULLS NOT DISTINCT (family_id, entity_type, entity_id, field, locale)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.content_translations TO authenticated;
GRANT ALL ON public.content_translations TO service_role;
ALTER TABLE public.content_translations ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.daily_logbook_entries (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  entry_date date NOT NULL,
  sleep_rating integer,
  mood_rating integer,
  notes text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  planned_day_item_id uuid,
  CONSTRAINT daily_logbook_entries_pkey PRIMARY KEY (id),
  CONSTRAINT daily_logbook_entries_family_id_entry_date_key UNIQUE (family_id, entry_date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_logbook_entries TO authenticated;
GRANT ALL ON public.daily_logbook_entries TO service_role;
ALTER TABLE public.daily_logbook_entries ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.day_badges (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  day_date date NOT NULL,
  kind text NOT NULL,
  icon text,
  color text,
  label text,
  related_table text,
  related_id uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  deleted_at timestamp with time zone,
  CONSTRAINT day_badges_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.day_badges TO authenticated;
GRANT ALL ON public.day_badges TO service_role;
ALTER TABLE public.day_badges ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.day_template_blocks (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL,
  family_id uuid NOT NULL,
  "position" integer NOT NULL DEFAULT 0,
  start_time time without time zone NOT NULL,
  end_time time without time zone,
  title text NOT NULL,
  notes text,
  block_kind text NOT NULL DEFAULT 'routine'::text,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  activity_concept_id uuid,
  deleted_at timestamp with time zone,
  energy_delta smallint,
  CONSTRAINT day_template_blocks_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.day_template_blocks TO authenticated;
GRANT ALL ON public.day_template_blocks TO service_role;
ALTER TABLE public.day_template_blocks ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.device_sessions (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL,
  family_id uuid NOT NULL,
  session_token_hash text NOT NULL,
  expires_at timestamp with time zone,
  last_seen_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  CONSTRAINT device_sessions_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.device_sessions TO authenticated;
GRANT ALL ON public.device_sessions TO service_role;
ALTER TABLE public.device_sessions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.documents_registry (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  document_type text,
  title text NOT NULL,
  document_date date,
  storage_bucket text NOT NULL DEFAULT 'medical-documents'::text,
  storage_path text NOT NULL,
  mime_type text NOT NULL DEFAULT 'application/pdf'::text,
  file_size_bytes bigint,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  clinical_notes_enc bytea,
  planned_day_item_id uuid,
  CONSTRAINT documents_registry_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.documents_registry TO authenticated;
GRANT ALL ON public.documents_registry TO service_role;
ALTER TABLE public.documents_registry ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.elija_devices (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  device_name text NOT NULL,
  device_type text NOT NULL DEFAULT 'ipad'::text,
  pin_hash text NOT NULL,
  last_seen_at timestamp with time zone,
  last_location jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  last_snapshot_at timestamp with time zone,
  last_snapshot_slot text,
  last_snapshot_version integer,
  deleted_at timestamp with time zone,
  CONSTRAINT elija_devices_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.elija_devices TO authenticated;
GRANT ALL ON public.elija_devices TO service_role;
ALTER TABLE public.elija_devices ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.event_logs (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  device_id uuid,
  planner_item_id uuid,
  activity_concept_id uuid,
  event_type text NOT NULL,
  occurred_at timestamp with time zone NOT NULL DEFAULT now(),
  location jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  CONSTRAINT event_logs_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_logs TO authenticated;
GRANT ALL ON public.event_logs TO service_role;
ALTER TABLE public.event_logs ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.families (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  active_symbol_set_id uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  family_environment text NOT NULL DEFAULT 'customer'::text,
  erasure_requested_at timestamp with time zone,
  erasure_requested_by uuid,
  purged_at timestamp with time zone,
  is_public_demo boolean NOT NULL DEFAULT false,
  is_demo_sandbox boolean NOT NULL DEFAULT false,
  is_onboarding_template boolean NOT NULL DEFAULT false,
  onboarding_seeded_at timestamp with time zone,
  is_demo_master boolean NOT NULL DEFAULT false,
  offboarding_reason text,
  is_synthetic boolean NOT NULL DEFAULT false,
  CONSTRAINT families_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.families TO authenticated;
GRANT ALL ON public.families TO service_role;
ALTER TABLE public.families ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.family_onboarding (
family_id uuid NOT NULL,
  current_step text NOT NULL DEFAULT 'welcome'::text,
  completed_steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  skipped_steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  started_at timestamp with time zone NOT NULL DEFAULT now(),
  completed_at timestamp with time zone,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_by uuid,
  CONSTRAINT family_onboarding_pkey PRIMARY KEY (family_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_onboarding TO authenticated;
GRANT ALL ON public.family_onboarding TO service_role;
ALTER TABLE public.family_onboarding ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.family_settings (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  drive_inbox_folder_id text,
  drive_processed_folder_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  heartbeat_interval_minutes integer NOT NULL DEFAULT 60,
  calendar_mode text NOT NULL DEFAULT 'home_base'::text,
  apple_health_token text,
  apple_health_token_set_at timestamp with time zone,
  brain_rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  brand_logo_url text,
  is_heartbeat_paused boolean NOT NULL DEFAULT false,
  proactive_prep_enabled boolean NOT NULL DEFAULT true,
  proactive_prep_lead_days integer NOT NULL DEFAULT 3,
  system_output_language text NOT NULL DEFAULT 'de'::text,
  reminder_web_days_before integer NOT NULL DEFAULT 7,
  reminder_sms_days_before integer NOT NULL DEFAULT 2,
  bear_unread_at timestamp with time zone,
  daily_reminders_enabled boolean NOT NULL DEFAULT true,
  timezone text NOT NULL DEFAULT 'Europe/Berlin'::text,
  nightly_hr_watchdog_enabled boolean NOT NULL DEFAULT false,
  kid_view_routine_display text NOT NULL DEFAULT 'unpack'::text,
  night_mode_enabled boolean NOT NULL DEFAULT false,
  night_mode_type text NOT NULL DEFAULT 'amber-lava'::text,
  wake_up_time text NOT NULL DEFAULT '06:30'::text,
  backfill_threshold_months integer NOT NULL DEFAULT 6,
  region_code text NOT NULL DEFAULT 'DE-BY'::text,
  ai_autofill_enabled boolean NOT NULL DEFAULT false,
  auto_holiday_day_type text NOT NULL DEFAULT 'holiday_home'::text,
  ai_paused_until timestamp with time zone,
  heartbeat_ran_at timestamp with time zone,
  wallet_fish_low_water_mark integer NOT NULL DEFAULT 50,
  deleted_at timestamp with time zone,
  feature_flags jsonb NOT NULL DEFAULT '{}'::jsonb,
  energy_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  kid_view_timers_disabled boolean NOT NULL DEFAULT false,
  kid_view_upcoming_count integer,
  kid_exit_hold_seconds_phone smallint NOT NULL DEFAULT 0,
  kid_exit_hold_seconds_tablet smallint NOT NULL DEFAULT 4,
  kid_view_veto_enabled boolean NOT NULL DEFAULT false,
  kid_view_voice_enabled boolean NOT NULL DEFAULT false,
  voice_auto_announce boolean NOT NULL DEFAULT true,
  voice_tap_to_speak boolean NOT NULL DEFAULT true,
  voice_child_talker boolean NOT NULL DEFAULT true,
  voice_child_voice_id text NOT NULL DEFAULT 'pFZP5JQG7iQjIQuC4Bku'::text,
  child_voice_consent_at timestamp with time zone,
  child_voice_consent_by uuid,
  child_voice_sample_paths jsonb NOT NULL DEFAULT '[]'::jsonb,
  child_cloned_voice_id text,
  child_voice_mode text NOT NULL DEFAULT 'preset'::text,
  child_voice_samples jsonb NOT NULL DEFAULT '[]'::jsonb,
  child_voice_intro_at timestamp with time zone,
  kid_view_theme_switcher boolean NOT NULL DEFAULT true,
  live_day_override_date date,
  live_day_override_set_at timestamp with time zone,
  kid_parent_button_enabled boolean NOT NULL DEFAULT true,
  kid_parent_button_text text,
  kid_parent_button_icon text,
  autolog_enabled boolean NOT NULL DEFAULT true,
  autolog_voice_default boolean NOT NULL DEFAULT false,
  autolog_idle_close_seconds integer NOT NULL DEFAULT 18,
  afterglow_factor numeric(4,2) NOT NULL DEFAULT 0.30,
  afterglow_learned_for date,
  talk_theme_set_id uuid DEFAULT '7802efb5-8f5b-427d-b70b-4f059e6fdb47'::uuid,
  parent_talk_bear_requires_tap boolean NOT NULL DEFAULT false,
  parent_talk_audio_requires_tap boolean NOT NULL DEFAULT false,
  kid_locale text,
  kid_night_started_at timestamp with time zone,
  kid_night_released_at timestamp with time zone,
  kid_night_released_by uuid,
  kid_night_latest_wake text,
  kid_focus_lock boolean NOT NULL DEFAULT false,
  kid_night_paused_at timestamp with time zone,
  kid_night_quick_concepts uuid[] NOT NULL DEFAULT '{}'::uuid[],
  template_auto_update_mode text NOT NULL DEFAULT 'standard'::text,
  template_auto_update_last_run_on date,
  template_auto_update_approval text NOT NULL DEFAULT 'proposal'::text,
  kid_streak_enabled boolean NOT NULL DEFAULT true,
  kid_streak_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  kid_bear_presence text NOT NULL DEFAULT 'picture'::text,
  CONSTRAINT family_settings_pkey PRIMARY KEY (id),
  CONSTRAINT family_settings_family_id_key UNIQUE (family_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_settings TO authenticated;
GRANT ALL ON public.family_settings TO service_role;
ALTER TABLE public.family_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.focus_phrase_links (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  concept_key text NOT NULL,
  phrase_key text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_by uuid,
  CONSTRAINT focus_phrase_links_pkey PRIMARY KEY (id),
  CONSTRAINT focus_phrase_links_family_id_concept_key_phrase_key_key UNIQUE (family_id, concept_key, phrase_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.focus_phrase_links TO authenticated;
GRANT ALL ON public.focus_phrase_links TO service_role;
ALTER TABLE public.focus_phrase_links ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.future_timeline_items (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  title text NOT NULL,
  notes text,
  kind text NOT NULL DEFAULT 'todo'::text,
  priority text NOT NULL DEFAULT 'normal'::text,
  due_date date,
  due_time time without time zone,
  status text NOT NULL DEFAULT 'pending'::text,
  completed_at timestamp with time zone,
  completed_by uuid,
  related_table text,
  related_id uuid,
  tags text[] NOT NULL DEFAULT '{}'::text[],
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  source_document_id uuid,
  ai_draft text,
  ai_draft_generated_at timestamp with time zone,
  ai_draft_model text,
  resolution_storage_path text,
  resolution_uploaded_at timestamp with time zone,
  reminder_web_sent_at timestamp with time zone,
  reminder_sms_sent_at timestamp with time zone,
  recipient_user_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  channel text NOT NULL DEFAULT 'web'::text,
  repeat_until_done boolean NOT NULL DEFAULT false,
  snooze_count integer NOT NULL DEFAULT 0,
  last_fired_at timestamp with time zone,
  source text NOT NULL DEFAULT 'web'::text,
  deleted_at timestamp with time zone,
  CONSTRAINT future_timeline_items_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.future_timeline_items TO authenticated;
GRANT ALL ON public.future_timeline_items TO service_role;
ALTER TABLE public.future_timeline_items ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.health_metric_types (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  key text NOT NULL,
  label text NOT NULL,
  unit text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  is_deleted boolean NOT NULL DEFAULT false,
  family_id uuid,
  category text,
  deleted_at timestamp with time zone,
  CONSTRAINT health_metric_types_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.health_metric_types TO authenticated;
GRANT ALL ON public.health_metric_types TO service_role;
ALTER TABLE public.health_metric_types ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.health_observations (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  metric_type_id uuid NOT NULL,
  observed_at timestamp with time zone NOT NULL,
  value_numeric numeric,
  value_text text,
  unit text,
  source text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  planner_item_id uuid,
  planned_day_item_id uuid,
  is_archived boolean NOT NULL DEFAULT false,
  origin_label text,
  source_document_id uuid,
  external_id text,
  deleted_at timestamp with time zone,
  CONSTRAINT health_observations_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.health_observations TO authenticated;
GRANT ALL ON public.health_observations TO service_role;
ALTER TABLE public.health_observations ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.kid_focus_state (
family_id uuid NOT NULL,
  command_sequence bigint NOT NULL DEFAULT 0,
  command_open boolean NOT NULL DEFAULT false,
  command_at timestamp with time zone,
  observed_open boolean NOT NULL DEFAULT false,
  observed_sequence bigint NOT NULL DEFAULT 0,
  observed_at timestamp with time zone,
  CONSTRAINT kid_focus_state_pkey PRIMARY KEY (family_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kid_focus_state TO authenticated;
GRANT ALL ON public.kid_focus_state TO service_role;
ALTER TABLE public.kid_focus_state ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.life_events (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  child_id uuid,
  title text NOT NULL,
  occurred_on date NOT NULL,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  CONSTRAINT life_events_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.life_events TO authenticated;
GRANT ALL ON public.life_events TO service_role;
ALTER TABLE public.life_events ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.nutrition_log_entries (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  log_date date NOT NULL,
  tag_key text NOT NULL,
  amount numeric,
  unit text,
  notes text,
  created_by uuid NOT NULL,
  updated_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  is_deleted boolean NOT NULL DEFAULT false,
  is_archived boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  planned_day_item_id uuid,
  CONSTRAINT nutrition_log_entries_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nutrition_log_entries TO authenticated;
GRANT ALL ON public.nutrition_log_entries TO service_role;
ALTER TABLE public.nutrition_log_entries ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.nutrition_logs (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  log_date date NOT NULL,
  tag_keys text[] NOT NULL DEFAULT '{}'::text[],
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  CONSTRAINT nutrition_logs_pkey PRIMARY KEY (id),
  CONSTRAINT nutrition_logs_family_id_log_date_key UNIQUE (family_id, log_date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nutrition_logs TO authenticated;
GRANT ALL ON public.nutrition_logs TO service_role;
ALTER TABLE public.nutrition_logs ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.nutrition_tags (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  tag_key text NOT NULL,
  label text NOT NULL,
  category text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  default_unit text,
  is_custom boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  grams_per_pack numeric,
  ml_per_serving numeric,
  CONSTRAINT nutrition_tags_pkey PRIMARY KEY (id),
  CONSTRAINT nutrition_tags_family_id_tag_key_key UNIQUE (family_id, tag_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nutrition_tags TO authenticated;
GRANT ALL ON public.nutrition_tags TO service_role;
ALTER TABLE public.nutrition_tags ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.profiles (
id uuid NOT NULL,
  family_id uuid,
  display_name text,
  avatar_url text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  locale text DEFAULT 'de'::text,
  deleted_at timestamp with time zone,
  active_family_id uuid,
  CONSTRAINT profiles_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.suggested_activity_queue (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  "position" smallint NOT NULL,
  activity_concept_id uuid,
  title text NOT NULL,
  rationale text,
  bridge_from_interest text,
  confidence numeric(3,2),
  source_memory_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  thought_id uuid,
  status text NOT NULL DEFAULT 'active'::text,
  valid_until timestamp with time zone,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  served_at timestamp with time zone,
  acted_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  deleted_at timestamp with time zone,
  CONSTRAINT suggested_activity_queue_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.suggested_activity_queue TO authenticated;
GRANT ALL ON public.suggested_activity_queue TO service_role;
ALTER TABLE public.suggested_activity_queue ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.symbol_assets (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  symbol_set_id uuid NOT NULL,
  activity_concept_id uuid NOT NULL,
  storage_path text NOT NULL,
  alt_text text NOT NULL,
  visual_complexity integer NOT NULL DEFAULT 1,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  content_type symbol_content_type NOT NULL DEFAULT 'ai_based'::symbol_content_type,
  CONSTRAINT symbol_assets_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.symbol_assets TO authenticated;
GRANT ALL ON public.symbol_assets TO service_role;
ALTER TABLE public.symbol_assets ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.symbol_sets (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  name text NOT NULL,
  description text,
  license_notes text,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  design_prompt text,
  deleted_at timestamp with time zone,
  visibility symbol_set_visibility NOT NULL DEFAULT 'private'::symbol_set_visibility,
  content_type symbol_content_type NOT NULL DEFAULT 'ai_based'::symbol_content_type,
  origin_set_id uuid,
  published_at timestamp with time zone,
  flag_count integer NOT NULL DEFAULT 0,
  moderation_state text NOT NULL DEFAULT 'clean'::text,
  design_type symbol_render_style NOT NULL DEFAULT 'vector'::symbol_render_style,
  hard_constraints text,
  origin_visibility symbol_set_visibility,
  installed_at timestamp with time zone,
  CONSTRAINT symbol_sets_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.symbol_sets TO authenticated;
GRANT ALL ON public.symbol_sets TO service_role;
ALTER TABLE public.symbol_sets ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.talk_custom_phrases (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid,
  area_id text NOT NULL,
  phrase_key text NOT NULL,
  nutrition_tag_key text,
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  source_locale text NOT NULL DEFAULT 'de'::text,
  night_available boolean NOT NULL DEFAULT false,
  is_draft boolean NOT NULL DEFAULT false,
  CONSTRAINT talk_custom_phrases_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.talk_custom_phrases TO authenticated;
GRANT ALL ON public.talk_custom_phrases TO service_role;
ALTER TABLE public.talk_custom_phrases ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.talk_phrase_wordings (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid,
  phrase_id text NOT NULL,
  locale text NOT NULL,
  text text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT talk_phrase_wordings_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.talk_phrase_wordings TO authenticated;
GRANT ALL ON public.talk_phrase_wordings TO service_role;
ALTER TABLE public.talk_phrase_wordings ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.talk_slot_prefs (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid,
  slot_key text NOT NULL,
  is_hidden boolean NOT NULL DEFAULT false,
  sort_index integer,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  energy_points smallint,
  night_available boolean,
  compact_tiles boolean,
  tile_labels jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT talk_slot_prefs_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.talk_slot_prefs TO authenticated;
GRANT ALL ON public.talk_slot_prefs TO service_role;
ALTER TABLE public.talk_slot_prefs ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.talk_symbol_assets (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid,
  symbol_key text NOT NULL,
  storage_path text NOT NULL,
  alt_text text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  symbol_set_id uuid,
  CONSTRAINT talk_symbol_assets_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.talk_symbol_assets TO authenticated;
GRANT ALL ON public.talk_symbol_assets TO service_role;
ALTER TABLE public.talk_symbol_assets ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.user_roles (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  family_id uuid NOT NULL,
  role app_role NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  CONSTRAINT user_roles_pkey PRIMARY KEY (id),
  CONSTRAINT user_roles_user_id_family_id_role_key UNIQUE (user_id, family_id, role)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.web_push_subscriptions (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  user_id uuid NOT NULL,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  last_used_at timestamp with time zone,
  expired_at timestamp with time zone,
  deleted_at timestamp with time zone,
  CONSTRAINT web_push_subscriptions_pkey PRIMARY KEY (id),
  CONSTRAINT web_push_subscriptions_endpoint_key UNIQUE (endpoint)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.web_push_subscriptions TO authenticated;
GRANT ALL ON public.web_push_subscriptions TO service_role;
ALTER TABLE public.web_push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.wish_promises (
id uuid NOT NULL DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  concept_id uuid,
  label text NOT NULL,
  kind text NOT NULL,
  started_at timestamp with time zone NOT NULL DEFAULT now(),
  target_at timestamp with time zone,
  target_date date,
  paused_at timestamp with time zone,
  status text NOT NULL DEFAULT 'active'::text,
  message_id text,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  change_kind text,
  changed_at timestamp with time zone,
  target_time text,
  planned_item_id uuid,
  replacement_concept_id uuid,
  replacement_label text,
  pause_reason text,
  dismissed_at timestamp with time zone,
  timeless boolean NOT NULL DEFAULT false,
  CONSTRAINT wish_promises_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wish_promises TO authenticated;
GRANT ALL ON public.wish_promises TO service_role;
ALTER TABLE public.wish_promises ENABLE ROW LEVEL SECURITY;

-- 3. Foreign Keys (added after tables so circular references never fail)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agent_notifications_caregiver_profile_id_fkey') THEN
    ALTER TABLE public.agent_notifications ADD CONSTRAINT agent_notifications_caregiver_profile_id_fkey FOREIGN KEY (caregiver_profile_id) REFERENCES caregiver_profiles(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'day_template_snapshots_template_id_fkey') THEN
    ALTER TABLE public.day_template_snapshots ADD CONSTRAINT day_template_snapshots_template_id_fkey FOREIGN KEY (template_id) REFERENCES day_templates(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'template_auto_updates_template_id_fkey') THEN
    ALTER TABLE public.template_auto_updates ADD CONSTRAINT template_auto_updates_template_id_fkey FOREIGN KEY (template_id) REFERENCES day_templates(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'day_flow_events_planned_day_id_fkey') THEN
    ALTER TABLE public.day_flow_events ADD CONSTRAINT day_flow_events_planned_day_id_fkey FOREIGN KEY (planned_day_id) REFERENCES planned_days(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'planned_day_items_parent_item_id_fkey') THEN
    ALTER TABLE public.planned_day_items ADD CONSTRAINT planned_day_items_parent_item_id_fkey FOREIGN KEY (parent_item_id) REFERENCES planned_day_items(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'planned_day_items_planned_day_id_fkey') THEN
    ALTER TABLE public.planned_day_items ADD CONSTRAINT planned_day_items_planned_day_id_fkey FOREIGN KEY (planned_day_id) REFERENCES planned_days(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'planned_day_items_saved_routine_id_fkey') THEN
    ALTER TABLE public.planned_day_items ADD CONSTRAINT planned_day_items_saved_routine_id_fkey FOREIGN KEY (saved_routine_id) REFERENCES saved_routines(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'planned_day_items_template_id_fkey') THEN
    ALTER TABLE public.planned_day_items ADD CONSTRAINT planned_day_items_template_id_fkey FOREIGN KEY (template_id) REFERENCES day_templates(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'saved_routine_items_saved_routine_id_fkey') THEN
    ALTER TABLE public.saved_routine_items ADD CONSTRAINT saved_routine_items_saved_routine_id_fkey FOREIGN KEY (saved_routine_id) REFERENCES saved_routines(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'activity_concepts_family_id_fkey') THEN
    ALTER TABLE public.activity_concepts ADD CONSTRAINT activity_concepts_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'activity_concepts_location_id_fkey') THEN
    ALTER TABLE public.activity_concepts ADD CONSTRAINT activity_concepts_location_id_fkey FOREIGN KEY (location_id) REFERENCES locations(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'activity_concepts_parent_concept_id_fkey') THEN
    ALTER TABLE public.activity_concepts ADD CONSTRAINT activity_concepts_parent_concept_id_fkey FOREIGN KEY (parent_concept_id) REFERENCES activity_concepts(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'audit_events_family_id_fkey') THEN
    ALTER TABLE public.audit_events ADD CONSTRAINT audit_events_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'child_choice_stats_activity_concept_id_fkey') THEN
    ALTER TABLE public.child_choice_stats ADD CONSTRAINT child_choice_stats_activity_concept_id_fkey FOREIGN KEY (activity_concept_id) REFERENCES activity_concepts(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'content_translations_family_id_fkey') THEN
    ALTER TABLE public.content_translations ADD CONSTRAINT content_translations_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'daily_logbook_entries_family_id_fkey') THEN
    ALTER TABLE public.daily_logbook_entries ADD CONSTRAINT daily_logbook_entries_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'day_badges_family_id_fkey') THEN
    ALTER TABLE public.day_badges ADD CONSTRAINT day_badges_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'day_template_blocks_activity_concept_id_fkey') THEN
    ALTER TABLE public.day_template_blocks ADD CONSTRAINT day_template_blocks_activity_concept_id_fkey FOREIGN KEY (activity_concept_id) REFERENCES activity_concepts(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'day_template_blocks_template_id_fkey') THEN
    ALTER TABLE public.day_template_blocks ADD CONSTRAINT day_template_blocks_template_id_fkey FOREIGN KEY (template_id) REFERENCES day_templates(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'device_sessions_device_id_fkey') THEN
    ALTER TABLE public.device_sessions ADD CONSTRAINT device_sessions_device_id_fkey FOREIGN KEY (device_id) REFERENCES elija_devices(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'device_sessions_family_id_fkey') THEN
    ALTER TABLE public.device_sessions ADD CONSTRAINT device_sessions_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'documents_registry_family_id_fkey') THEN
    ALTER TABLE public.documents_registry ADD CONSTRAINT documents_registry_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'elija_devices_family_id_fkey') THEN
    ALTER TABLE public.elija_devices ADD CONSTRAINT elija_devices_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'event_logs_activity_concept_id_fkey') THEN
    ALTER TABLE public.event_logs ADD CONSTRAINT event_logs_activity_concept_id_fkey FOREIGN KEY (activity_concept_id) REFERENCES activity_concepts(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'event_logs_device_id_fkey') THEN
    ALTER TABLE public.event_logs ADD CONSTRAINT event_logs_device_id_fkey FOREIGN KEY (device_id) REFERENCES elija_devices(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'event_logs_family_id_fkey') THEN
    ALTER TABLE public.event_logs ADD CONSTRAINT event_logs_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'families_active_symbol_set_id_fkey') THEN
    ALTER TABLE public.families ADD CONSTRAINT families_active_symbol_set_id_fkey FOREIGN KEY (active_symbol_set_id) REFERENCES symbol_sets(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'family_onboarding_family_id_fkey') THEN
    ALTER TABLE public.family_onboarding ADD CONSTRAINT family_onboarding_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'family_settings_talk_theme_set_id_fkey') THEN
    ALTER TABLE public.family_settings ADD CONSTRAINT family_settings_talk_theme_set_id_fkey FOREIGN KEY (talk_theme_set_id) REFERENCES symbol_sets(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'focus_phrase_links_family_id_fkey') THEN
    ALTER TABLE public.focus_phrase_links ADD CONSTRAINT focus_phrase_links_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'future_timeline_items_source_document_id_fkey') THEN
    ALTER TABLE public.future_timeline_items ADD CONSTRAINT future_timeline_items_source_document_id_fkey FOREIGN KEY (source_document_id) REFERENCES documents_registry(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'health_metric_types_family_id_fkey') THEN
    ALTER TABLE public.health_metric_types ADD CONSTRAINT health_metric_types_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'health_observations_family_id_fkey') THEN
    ALTER TABLE public.health_observations ADD CONSTRAINT health_observations_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'health_observations_metric_type_id_fkey') THEN
    ALTER TABLE public.health_observations ADD CONSTRAINT health_observations_metric_type_id_fkey FOREIGN KEY (metric_type_id) REFERENCES health_metric_types(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'health_observations_planned_day_item_id_fkey') THEN
    ALTER TABLE public.health_observations ADD CONSTRAINT health_observations_planned_day_item_id_fkey FOREIGN KEY (planned_day_item_id) REFERENCES planned_day_items(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'health_observations_source_document_id_fkey') THEN
    ALTER TABLE public.health_observations ADD CONSTRAINT health_observations_source_document_id_fkey FOREIGN KEY (source_document_id) REFERENCES documents_registry(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'kid_focus_state_family_id_fkey') THEN
    ALTER TABLE public.kid_focus_state ADD CONSTRAINT kid_focus_state_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'life_events_child_id_fkey') THEN
    ALTER TABLE public.life_events ADD CONSTRAINT life_events_child_id_fkey FOREIGN KEY (child_id) REFERENCES child_profiles(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'life_events_family_id_fkey') THEN
    ALTER TABLE public.life_events ADD CONSTRAINT life_events_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'nutrition_log_entries_family_id_fkey') THEN
    ALTER TABLE public.nutrition_log_entries ADD CONSTRAINT nutrition_log_entries_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'nutrition_logs_family_id_fkey') THEN
    ALTER TABLE public.nutrition_logs ADD CONSTRAINT nutrition_logs_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'nutrition_tags_family_id_fkey') THEN
    ALTER TABLE public.nutrition_tags ADD CONSTRAINT nutrition_tags_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_active_family_id_fkey') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_active_family_id_fkey FOREIGN KEY (active_family_id) REFERENCES families(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_family_id_fkey') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'suggested_activity_queue_activity_concept_id_fkey') THEN
    ALTER TABLE public.suggested_activity_queue ADD CONSTRAINT suggested_activity_queue_activity_concept_id_fkey FOREIGN KEY (activity_concept_id) REFERENCES activity_concepts(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'symbol_assets_activity_concept_id_fkey') THEN
    ALTER TABLE public.symbol_assets ADD CONSTRAINT symbol_assets_activity_concept_id_fkey FOREIGN KEY (activity_concept_id) REFERENCES activity_concepts(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'symbol_assets_family_id_fkey') THEN
    ALTER TABLE public.symbol_assets ADD CONSTRAINT symbol_assets_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'symbol_assets_symbol_set_id_fkey') THEN
    ALTER TABLE public.symbol_assets ADD CONSTRAINT symbol_assets_symbol_set_id_fkey FOREIGN KEY (symbol_set_id) REFERENCES symbol_sets(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'symbol_sets_family_id_fkey') THEN
    ALTER TABLE public.symbol_sets ADD CONSTRAINT symbol_sets_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'symbol_sets_origin_set_id_fkey') THEN
    ALTER TABLE public.symbol_sets ADD CONSTRAINT symbol_sets_origin_set_id_fkey FOREIGN KEY (origin_set_id) REFERENCES symbol_sets(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'talk_custom_phrases_family_id_fkey') THEN
    ALTER TABLE public.talk_custom_phrases ADD CONSTRAINT talk_custom_phrases_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'talk_phrase_wordings_family_id_fkey') THEN
    ALTER TABLE public.talk_phrase_wordings ADD CONSTRAINT talk_phrase_wordings_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'talk_slot_prefs_family_id_fkey') THEN
    ALTER TABLE public.talk_slot_prefs ADD CONSTRAINT talk_slot_prefs_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'talk_symbol_assets_family_id_fkey') THEN
    ALTER TABLE public.talk_symbol_assets ADD CONSTRAINT talk_symbol_assets_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'talk_symbol_assets_symbol_set_id_fkey') THEN
    ALTER TABLE public.talk_symbol_assets ADD CONSTRAINT talk_symbol_assets_symbol_set_id_fkey FOREIGN KEY (symbol_set_id) REFERENCES symbol_sets(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_roles_family_id_fkey') THEN
    ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'web_push_subscriptions_family_id_fkey') THEN
    ALTER TABLE public.web_push_subscriptions ADD CONSTRAINT web_push_subscriptions_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wish_promises_family_id_fkey') THEN
    ALTER TABLE public.wish_promises ADD CONSTRAINT wish_promises_family_id_fkey FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE;
  END IF;
END $$;

-- 4. Core Helper Functions & RPCs
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _family_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND family_id = _family_id
      AND role = _role
      AND is_deleted = false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_family_member(_family_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE family_id = _family_id
      AND user_id = auth.uid()
      AND is_deleted = false
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_family(_family_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.has_role(auth.uid(), _family_id, 'admin')
      OR public.has_role(auth.uid(), _family_id, 'caregiver');
$$;

CREATE OR REPLACE FUNCTION public.can_read_symbol_set(_set_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.symbol_sets s
    WHERE s.id = _set_id
      AND s.is_deleted = false
      AND s.deleted_at IS NULL
      AND (
        public.is_family_member(s.family_id)
        OR (s.visibility IN ('official', 'community') AND s.moderation_state <> 'archived')
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_read_symbol_storage_path(_path text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.symbol_assets a
    WHERE a.storage_path = _path
      AND a.is_deleted = false
      AND a.deleted_at IS NULL
      AND (
        public.is_family_member(a.family_id)
        OR public.can_read_symbol_set(a.symbol_set_id)
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.energy_two_axis_step(_battery text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
  SELECT CASE _battery
    WHEN 'charged' THEN 'charge2'
    WHEN 'recovered' THEN 'charge1'
    WHEN 'same' THEN 'neutral'
    WHEN 'tired' THEN 'drain1'
    WHEN 'empty' THEN 'drain2'
  END;
$$;

CREATE OR REPLACE FUNCTION public.energy_two_axis_battery(_step text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
  SELECT CASE _step
    WHEN 'charge2' THEN 'charged'
    WHEN 'charge1' THEN 'recovered'
    WHEN 'neutral' THEN 'same'
    WHEN 'drain1' THEN 'tired'
    WHEN 'drain2' THEN 'empty'
    ELSE 'same'
  END;
$$;

CREATE OR REPLACE FUNCTION public.energy_two_axis_afterglow(_feel text, _battery text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN _feel IN ('loves','easy') AND _battery IN ('tired','empty') THEN 'often'
    WHEN _feel = 'meltdown' AND _battery = 'empty' THEN 'often'
    WHEN _battery = 'empty' THEN 'may'
    WHEN _battery = 'tired' AND _feel IN ('resists','meltdown') THEN 'may'
    ELSE 'none'
  END;
$$;

CREATE OR REPLACE FUNCTION public.command_kid_focus(p_family_id uuid, p_open boolean)
RETURNS SETOF public.kid_focus_state
LANGUAGE sql
SET search_path TO 'public'
AS $$
  INSERT INTO public.kid_focus_state(family_id, command_sequence, command_open, command_at)
  VALUES (p_family_id, 1, p_open, now())
  ON CONFLICT (family_id) DO UPDATE
  SET command_sequence = kid_focus_state.command_sequence + 1,
      command_open = EXCLUDED.command_open,
      command_at = EXCLUDED.command_at
  RETURNING *;
$$;

CREATE OR REPLACE FUNCTION public.claim_talk_voice_retake(_family uuid, _founder boolean, _text text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE used integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(_family::text || ':manual-voice'));
  SELECT count(*) INTO used
  FROM public.voice_events
  WHERE family_id = _family
    AND kind = 'manual_rerecord'
    AND occurred_at >= (date_trunc('day', now() AT TIME ZONE 'Europe/Berlin') AT TIME ZONE 'Europe/Berlin');
  IF NOT _founder AND used >= 10 THEN RETURN false; END IF;
  INSERT INTO public.voice_events(family_id, kind, outcome, view, device_id, source, text, occurred_at)
  VALUES (_family, 'manual_rerecord', 'reserved', 'admin', 'server', 'talk_studio', _text, now());
  RETURN true;
END;
$$;

-- Auth lifecycle trigger: creates a profile row when a new user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', split_part(COALESCE(NEW.email, ''), '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5. Row-Level Security Policies (Family-Scoped, No Self-Escalation)

CREATE POLICY calendar_days_read ON public.calendar_days FOR SELECT TO authenticated USING (true);
CREATE POLICY caregiver_profiles_family_all ON public.caregiver_profiles FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY child_profiles_family_all ON public.child_profiles FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY concept_registry_read ON public.concept_registry FOR SELECT TO authenticated USING (true);
CREATE POLICY day_templates_family_all ON public.day_templates FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY family_events_family_all ON public.family_events FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY family_invites_family_all ON public.family_invites FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY kid_ui_nudges_family_all ON public.kid_ui_nudges FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY locations_family_all ON public.locations FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY planned_days_family_all ON public.planned_days FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY saved_routines_family_all ON public.saved_routines FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY special_interests_family_all ON public.special_interests FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY symbol_batch_jobs_family_all ON public.symbol_batch_jobs FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY unified_messages_family_all ON public.unified_messages FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY voice_clips_family_all ON public.voice_clips FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY voice_events_family_all ON public.voice_events FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY agent_notifications_family_all ON public.agent_notifications FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY day_template_snapshots_family_all ON public.day_template_snapshots FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY template_auto_updates_family_all ON public.template_auto_updates FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY day_flow_events_family_all ON public.day_flow_events FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY planned_day_items_family_all ON public.planned_day_items FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY saved_routine_items_family_all ON public.saved_routine_items FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY activity_concepts_family_all ON public.activity_concepts FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY audit_events_family_all ON public.audit_events FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY child_choice_stats_family_all ON public.child_choice_stats FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY content_translations_family_all ON public.content_translations FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY daily_logbook_entries_family_all ON public.daily_logbook_entries FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY day_badges_family_all ON public.day_badges FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY day_template_blocks_family_all ON public.day_template_blocks FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY device_sessions_family_all ON public.device_sessions FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY documents_registry_family_all ON public.documents_registry FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY elija_devices_family_all ON public.elija_devices FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY event_logs_family_all ON public.event_logs FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY families_member_select ON public.families FOR SELECT TO authenticated USING (public.is_family_member(id));
CREATE POLICY families_admin_update ON public.families FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), id, 'admin'));
CREATE POLICY family_onboarding_family_all ON public.family_onboarding FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY family_settings_family_all ON public.family_settings FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY focus_phrase_links_family_all ON public.focus_phrase_links FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY future_timeline_items_family_all ON public.future_timeline_items FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY health_metric_types_family_all ON public.health_metric_types FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY health_observations_family_all ON public.health_observations FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY kid_focus_state_family_all ON public.kid_focus_state FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY life_events_family_all ON public.life_events FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY nutrition_log_entries_family_all ON public.nutrition_log_entries FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY nutrition_logs_family_all ON public.nutrition_logs FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY nutrition_tags_family_all ON public.nutrition_tags FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY profiles_self_all ON public.profiles FOR ALL TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY suggested_activity_queue_family_all ON public.suggested_activity_queue FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY symbol_assets_read ON public.symbol_assets FOR SELECT TO authenticated USING (public.is_family_member(family_id) OR public.can_read_symbol_set(symbol_set_id));
CREATE POLICY symbol_assets_manage ON public.symbol_assets FOR ALL TO authenticated USING (family_id IS NOT NULL AND public.can_manage_family(family_id)) WITH CHECK (family_id IS NOT NULL AND public.can_manage_family(family_id));
CREATE POLICY symbol_sets_read ON public.symbol_sets FOR SELECT TO authenticated USING (public.can_read_symbol_set(id));
CREATE POLICY symbol_sets_manage ON public.symbol_sets FOR ALL TO authenticated USING (family_id IS NOT NULL AND public.can_manage_family(family_id)) WITH CHECK (family_id IS NOT NULL AND public.can_manage_family(family_id));
CREATE POLICY talk_custom_phrases_family_all ON public.talk_custom_phrases FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY talk_phrase_wordings_family_all ON public.talk_phrase_wordings FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY talk_slot_prefs_family_all ON public.talk_slot_prefs FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY talk_symbol_assets_family_all ON public.talk_symbol_assets FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY user_roles_member_select ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_family_member(family_id));
CREATE POLICY user_roles_admin_manage ON public.user_roles FOR ALL TO authenticated USING (public.has_role(auth.uid(), family_id, 'admin')) WITH CHECK (public.has_role(auth.uid(), family_id, 'admin'));
CREATE POLICY web_push_subscriptions_family_all ON public.web_push_subscriptions FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
CREATE POLICY wish_promises_family_all ON public.wish_promises FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));

-- 6. Storage Bucket & Scoped Policies ("symbol-assets")
INSERT INTO storage.buckets (id, name, public)
VALUES ('symbol-assets', 'symbol-assets', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS symbol_assets_storage_select ON storage.objects;
CREATE POLICY symbol_assets_storage_select
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'symbol-assets' AND public.can_read_symbol_storage_path(name));

DROP POLICY IF EXISTS symbol_assets_storage_insert ON storage.objects;
CREATE POLICY symbol_assets_storage_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'symbol-assets');

