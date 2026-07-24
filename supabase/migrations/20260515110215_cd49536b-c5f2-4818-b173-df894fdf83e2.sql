-- One-off cleanup of sandbox test data generated during the Pre-Launch Polish E2E
-- simulation on 2026-05-15. Targets are pinned by id so this migration is a
-- no-op once the rows are gone (safe to replay).

-- 1) Sandbox custom nutrition tag "TestSuppe" (slug=testsuppe)
DELETE FROM public.nutrition_tags
 WHERE id = '249b5bfa-a719-4451-aefe-a79ae6c0931c'
   AND tag_key = 'testsuppe';

-- 2) Sandbox bowel_movement observation logged on 2026-05-15
DELETE FROM public.health_observations
 WHERE id = 'c227b410-df61-43ca-a80d-57797a8acaaf';

-- 3) Defensive sweep: any nutrition_logs for 2026-05-15 still referencing the
-- testsuppe tag (none expected; the simulation never wrote a log row).
DELETE FROM public.nutrition_logs
 WHERE log_date = '2026-05-15'
   AND 'testsuppe' = ANY(tag_keys);
