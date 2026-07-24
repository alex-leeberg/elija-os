-- Deterministic UUID for the isolated dev test family
INSERT INTO public.families (id, name, created_by, updated_by)
VALUES (
  '00000000-dead-beef-0000-000000000001',
  '__DEV_TEST_FAMILY__',
  NULL,
  NULL
)
ON CONFLICT (id) DO NOTHING;

-- Credentials store for the dev parent. Service-role only.
CREATE TABLE IF NOT EXISTS public.dev_test_credentials (
  email text PRIMARY KEY,
  password text NOT NULL,
  user_id uuid,
  family_id uuid NOT NULL REFERENCES public.families(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.dev_test_credentials ENABLE ROW LEVEL SECURITY;
-- Intentionally NO policies: deny-all to anon + authenticated.
-- Only supabaseAdmin (service role) can read/write.