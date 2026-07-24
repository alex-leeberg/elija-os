ALTER TABLE public.day_template_blocks
ADD COLUMN IF NOT EXISTS activity_concept_id uuid REFERENCES public.activity_concepts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS day_template_blocks_activity_concept_idx
ON public.day_template_blocks(activity_concept_id)
WHERE is_deleted = false;

UPDATE public.day_template_blocks b
SET activity_concept_id = c.id
FROM public.activity_concepts c
WHERE b.activity_concept_id IS NULL
  AND b.family_id = c.family_id
  AND c.is_deleted = false
  AND lower(trim(b.title)) = lower(trim(c.label));

DO $$
BEGIN
  PERFORM cron.unschedule('rolling-horizon-2h');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  PERFORM cron.unschedule('rolling-horizon-hourly');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  PERFORM cron.unschedule('rolling-horizon-daily');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'rolling-horizon-2h',
  '0 */2 * * *',
  $$
  SELECT net.http_post(
    url := 'https://elija.life/api/public/cron/rolling-horizon',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT cron_secret FROM public.agent_runtime_config ORDER BY updated_at DESC LIMIT 1)
    ),
    body := jsonb_build_object('source', 'pg_cron')
  );
  $$
);