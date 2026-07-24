-- Epic 2: Global Concept Colors
-- Add a nullable pastel color key to activity_concepts so Admin/Parent views
-- (Plan, Live, Mobile Drawer) can paint the standard item cards with the
-- per-concept color while the Kid View remains strictly unaffected
-- (enforced client-side in src/lib/sync/shapeQueueForKidView.ts).

ALTER TABLE public.activity_concepts
  ADD COLUMN IF NOT EXISTS color text;

COMMENT ON COLUMN public.activity_concepts.color IS
  'Pastel color key (blue|pink|mint|peach|lavender) used by Admin/Parent views only. MUST be stripped before sending to Kid View (see shapeQueueForKidView).';