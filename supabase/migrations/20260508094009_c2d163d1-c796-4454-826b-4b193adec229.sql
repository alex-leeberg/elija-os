
-- 1. Health metric types: add height + head_circumference
INSERT INTO public.health_metric_types (key, label, unit) VALUES
  ('height', 'Height', 'cm'),
  ('head_circumference', 'Head Circumference', 'cm'),
  ('weight', 'Weight', 'kg')
ON CONFLICT (key) DO NOTHING;

-- 2. Per-admin daily metric entries (sleep, mood, notes, bowel, etc.)
CREATE TABLE public.daily_metric_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id),
  entry_date date NOT NULL,
  metric_kind text NOT NULL CHECK (metric_kind IN ('sleep','mood','notes','bowel')),
  value_numeric numeric,
  value_text text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid NOT NULL,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  is_deleted boolean NOT NULL DEFAULT false,
  UNIQUE (family_id, entry_date, metric_kind, created_by)
);
CREATE INDEX idx_daily_metric_entries_family_date ON public.daily_metric_entries (family_id, entry_date) WHERE is_deleted = false;

ALTER TABLE public.daily_metric_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Family members can view daily metric entries" ON public.daily_metric_entries
  FOR SELECT TO authenticated USING (is_family_member(family_id) AND is_deleted = false);
CREATE POLICY "Family managers can insert daily metric entries" ON public.daily_metric_entries
  FOR INSERT TO authenticated WITH CHECK (can_manage_family(family_id) AND created_by = auth.uid());
CREATE POLICY "Owners can update own daily metric entries" ON public.daily_metric_entries
  FOR UPDATE TO authenticated USING (can_manage_family(family_id) AND created_by = auth.uid())
  WITH CHECK (can_manage_family(family_id) AND created_by = auth.uid());

CREATE TRIGGER update_daily_metric_entries_updated_at BEFORE UPDATE ON public.daily_metric_entries
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Per-admin nutrition log entries (replacement for tag_keys array)
ALTER TABLE public.nutrition_tags ADD COLUMN IF NOT EXISTS default_unit text;

CREATE TABLE public.nutrition_log_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id),
  log_date date NOT NULL,
  tag_key text NOT NULL,
  amount numeric,
  unit text,
  notes text,
  created_by uuid NOT NULL,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  is_deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX idx_nutrition_log_entries_family_date ON public.nutrition_log_entries (family_id, log_date) WHERE is_deleted = false;

ALTER TABLE public.nutrition_log_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Family members can view nutrition log entries" ON public.nutrition_log_entries
  FOR SELECT TO authenticated USING (is_family_member(family_id) AND is_deleted = false);
CREATE POLICY "Family managers can insert nutrition log entries" ON public.nutrition_log_entries
  FOR INSERT TO authenticated WITH CHECK (can_manage_family(family_id) AND created_by = auth.uid());
CREATE POLICY "Owners can update own nutrition log entries" ON public.nutrition_log_entries
  FOR UPDATE TO authenticated USING (can_manage_family(family_id) AND created_by = auth.uid())
  WITH CHECK (can_manage_family(family_id) AND created_by = auth.uid());

CREATE TRIGGER update_nutrition_log_entries_updated_at BEFORE UPDATE ON public.nutrition_log_entries
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4. Daily reminder state (gates web/SMS ack rules)
CREATE TABLE public.daily_reminder_state (
  family_id uuid NOT NULL REFERENCES public.families(id),
  target_date date NOT NULL,
  level smallint NOT NULL CHECK (level IN (1,2,3)),
  channel text NOT NULL CHECK (channel IN ('web','sms','web_ack','sms_ack')),
  recipient_user_id uuid,
  sent_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (family_id, target_date, level, channel, recipient_user_id)
);
ALTER TABLE public.daily_reminder_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Family members can view reminder state" ON public.daily_reminder_state
  FOR SELECT TO authenticated USING (is_family_member(family_id));

-- Note: writes happen only via service-role server functions; no INSERT/UPDATE policy needed.

-- 5. Family-level + per-admin reminder prefs
ALTER TABLE public.family_settings ADD COLUMN IF NOT EXISTS daily_reminders_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE public.caregiver_profiles ADD COLUMN IF NOT EXISTS reminder_prefs jsonb NOT NULL DEFAULT '{
  "level1_web_time": "21:00",
  "level2_sms_time": "10:00",
  "opt_out_level1": false,
  "opt_out_level2": false,
  "opt_out_level3": false
}'::jsonb;

-- Recipient FK (nullable, not enforced) intentionally not added — recipient is auth.users id.
