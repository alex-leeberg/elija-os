
-- Phase 7.3: Special Interests + Phase 7.4: Trusted-Human Failover dry-run

CREATE TABLE IF NOT EXISTS public.special_interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  tag text NOT NULL,
  intensity int NOT NULL DEFAULT 3 CHECK (intensity BETWEEN 1 AND 5),
  started_at timestamptz NOT NULL DEFAULT now(),
  faded_at timestamptz,
  source text NOT NULL DEFAULT 'manual',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_special_interest_family_tag
  ON public.special_interests(family_id, lower(tag)) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_special_interests_family_active
  ON public.special_interests(family_id) WHERE faded_at IS NULL AND is_deleted = false;

ALTER TABLE public.special_interests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "family members read special_interests"
  ON public.special_interests FOR SELECT TO authenticated
  USING (public.is_family_member(family_id));
CREATE POLICY "family managers write special_interests"
  ON public.special_interests FOR ALL TO authenticated
  USING (public.can_manage_family(family_id))
  WITH CHECK (public.can_manage_family(family_id));

CREATE TRIGGER trg_special_interests_updated_at
  BEFORE UPDATE ON public.special_interests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed from child_profiles.interests (comma-separated text) for any family
-- that has a profile but no special_interests yet.
INSERT INTO public.special_interests (family_id, tag, intensity, source)
SELECT
  cp.family_id,
  trim(both ' ' FROM tag) AS tag,
  3 AS intensity,
  'seed_child_profile' AS source
FROM public.child_profiles cp
CROSS JOIN LATERAL regexp_split_to_table(COALESCE(cp.interests,''), '[,\n;]+') AS tag
WHERE cp.is_deleted = false
  AND cp.is_active = true
  AND length(trim(both ' ' FROM tag)) BETWEEN 2 AND 64
  AND NOT EXISTS (
    SELECT 1 FROM public.special_interests si
    WHERE si.family_id = cp.family_id AND lower(si.tag) = lower(trim(both ' ' FROM tag))
      AND si.is_deleted = false
  )
ON CONFLICT DO NOTHING;

-- Activate Phase 7.3 + 7.4 goals on every family
UPDATE public.agent_goals
SET enabled = true,
    category = 'active',
    severity_on_fail = 'low',
    max_retries = 1,
    schedule_cron = '0 7-21 * * *',
    expected_max_gap_seconds = 7200,
    owner_route = '/api/public/cron/special-interest-infusion',
    updated_at = now()
WHERE slug = 'special_interest_infusion';

UPDATE public.agent_goals
SET enabled = true,
    category = 'active',
    severity_on_fail = 'critical',
    max_retries = 0,
    schedule_cron = '*/5 * * * *',
    expected_max_gap_seconds = 1200,
    owner_route = '/api/public/cron/trusted-human-failover',
    updated_at = now()
WHERE slug = 'trusted_human_failover';

-- Register pg_cron jobs (apikey pattern)
DO $$
DECLARE
  v_anon text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsdGp3bXR3d25qcWxrdGtxaGl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTI1MTEsImV4cCI6MjA5Mjk4ODUxMX0.s9KAOSG3XI4CsmQXfitOQV4-QBmcEjEsmlMEX6xv16M';
  v_base text := 'https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app';
BEGIN
  PERFORM cron.unschedule('special-interest-infusion') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname='special-interest-infusion');
  PERFORM cron.unschedule('trusted-human-failover') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname='trusted-human-failover');

  PERFORM cron.schedule(
    'special-interest-infusion',
    '0 7-21 * * *',
    format($q$ SELECT net.http_post(
      url := %L,
      headers := jsonb_build_object('Content-Type','application/json','apikey',%L),
      body := '{}'::jsonb
    ); $q$, v_base || '/api/public/cron/special-interest-infusion', v_anon)
  );

  PERFORM cron.schedule(
    'trusted-human-failover',
    '*/5 * * * *',
    format($q$ SELECT net.http_post(
      url := %L,
      headers := jsonb_build_object('Content-Type','application/json','apikey',%L),
      body := '{}'::jsonb
    ); $q$, v_base || '/api/public/cron/trusted-human-failover', v_anon)
  );
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'cron registration skipped: %', SQLERRM;
END $$;
