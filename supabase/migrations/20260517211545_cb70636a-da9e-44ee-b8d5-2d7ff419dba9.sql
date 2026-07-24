
-- 1) Agent goal transparency columns
ALTER TABLE public.agent_goals
  ADD COLUMN IF NOT EXISTS last_run_outcome text NOT NULL DEFAULT 'success',
  ADD COLUMN IF NOT EXISTS last_run_summary text,
  ADD COLUMN IF NOT EXISTS last_warnings jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.agent_goals
  DROP CONSTRAINT IF EXISTS agent_goals_outcome_check;
ALTER TABLE public.agent_goals
  ADD CONSTRAINT agent_goals_outcome_check
  CHECK (last_run_outcome IN ('success','success_skipped','success_noop','warning','failed','running'));

UPDATE public.agent_goals
   SET last_run_outcome = CASE
     WHEN last_status = 'failed'  THEN 'failed'
     WHEN last_status = 'running' THEN 'running'
     ELSE 'success'
   END
 WHERE last_run_outcome = 'success';

-- 2) Per-run history columns
ALTER TABLE public.agent_goal_runs
  ADD COLUMN IF NOT EXISTS outcome text,
  ADD COLUMN IF NOT EXISTS summary text,
  ADD COLUMN IF NOT EXISTS warnings jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 3) Allow family-wide claims (recipient_user_id may be NULL).
ALTER TABLE public.daily_reminder_state
  DROP CONSTRAINT IF EXISTS daily_reminder_state_pkey;
ALTER TABLE public.daily_reminder_state
  ALTER COLUMN recipient_user_id DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS daily_reminder_state_unique
  ON public.daily_reminder_state (family_id, target_date, level, channel, recipient_user_id)
  NULLS NOT DISTINCT;

-- 4) Web Push subscriptions
CREATE TABLE IF NOT EXISTS public.web_push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  expired_at timestamptz,
  UNIQUE (endpoint)
);

CREATE INDEX IF NOT EXISTS idx_web_push_subscriptions_family_user
  ON public.web_push_subscriptions (family_id, user_id) WHERE expired_at IS NULL;

ALTER TABLE public.web_push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members read subscriptions" ON public.web_push_subscriptions;
DROP POLICY IF EXISTS "users insert own subscription" ON public.web_push_subscriptions;
DROP POLICY IF EXISTS "users delete own subscription" ON public.web_push_subscriptions;

CREATE POLICY "members read subscriptions"
  ON public.web_push_subscriptions FOR SELECT
  TO authenticated
  USING (public.is_family_member(family_id));

CREATE POLICY "users insert own subscription"
  ON public.web_push_subscriptions FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_family_member(family_id));

CREATE POLICY "users delete own subscription"
  ON public.web_push_subscriptions FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());
