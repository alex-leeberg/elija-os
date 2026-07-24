ALTER TABLE public.child_profiles
ADD COLUMN IF NOT EXISTS biological_sex text
CHECK (biological_sex IN ('male', 'female'));

COMMENT ON COLUMN public.child_profiles.biological_sex IS
'Biological sex for clinical percentile (KiGGS) lookups only. Distinct from social pronouns. NULL until set.';