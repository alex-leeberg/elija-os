
-- Manipulate live items
UPDATE public.planner_items
  SET status='completed', completed_at=now()
  WHERE id='f77734d5-9e25-40ef-b1c2-6296c96ab142';
UPDATE public.planner_items SET position=2 WHERE id='f727aa8a-321e-41f8-81fa-0dc2dda3f15e';
UPDATE public.planner_items SET position=1 WHERE id='b01c27ab-9329-4d65-82f2-53cc3abc42a7';

-- PURGE: soft-delete all E2E test data
UPDATE public.planner_items SET is_deleted=true
  WHERE family_id='c8bfe37f-8899-4ffd-8999-2cb4d2954110'
    AND metadata->>'e2e_test'='epic_9_8';

UPDATE public.day_template_blocks SET is_deleted=true
  WHERE template_id='2964a20f-4708-4a6a-9af1-541ec994798e';

UPDATE public.day_templates SET is_deleted=true
  WHERE id='2964a20f-4708-4a6a-9af1-541ec994798e';

UPDATE public.daily_logbook_entries SET is_deleted=true
  WHERE family_id='c8bfe37f-8899-4ffd-8999-2cb4d2954110'
    AND metadata->>'e2e_test'='epic_9_8';

-- Purge any memory_chunks generated from this test data (if table exists)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='memory_chunks') THEN
    EXECUTE $sql$
      DELETE FROM public.memory_chunks
      WHERE family_id='c8bfe37f-8899-4ffd-8999-2cb4d2954110'
        AND (
          source_id IN (
            'f77734d5-9e25-40ef-b1c2-6296c96ab142',
            'f727aa8a-321e-41f8-81fa-0dc2dda3f15e',
            'b01c27ab-9329-4d65-82f2-53cc3abc42a7',
            '2964a20f-4708-4a6a-9af1-541ec994798e',
            '7a677548-abba-4242-87dc-39964ed4595b'
          )
          OR (metadata->>'e2e_test')='epic_9_8'
        )
    $sql$;
  END IF;
END $$;
