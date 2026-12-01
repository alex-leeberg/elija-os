-- =============================================================================
-- Elija OS — Open-Source Seed ("Klar" Official Symbol Set + Starter Concepts)
-- =============================================================================
-- Seeds the official "Klar" symbol set for self-hosted instances.
-- Binary image files can be uploaded into the `symbol-assets` storage bucket
-- using `bun run scripts/seed-klar-storage.ts <asset-directory>`.

-- System family row that owns the official open-source "Klar" symbol set
INSERT INTO public.families (id, name, family_environment)
VALUES (
  '00000000-0000-4000-8000-000000000000',
  'Elija OS System',
  'system'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.symbol_sets (
  id,
  family_id,
  name,
  description,
  visibility,
  design_type,
  content_type,
  is_system,
  is_deleted
) VALUES (
  '7802efb5-8f5b-427d-b70b-4f059e6fdb47',
  '00000000-0000-4000-8000-000000000000',
  'Klar',
  'Elija OS Open-Source AAC Pictogram Set ("Klar")',
  'official',
  'vector',
  'ai_based',
  true,
  false
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.concept_registry (concept_key, label_de, label_en, tags, is_canonical)
VALUES
  ('breakfast',    'Frühstück',       'Breakfast',       ARRAY['food'],       true),
  ('lunch',        'Mittagessen',     'Lunch',           ARRAY['food'],       true),
  ('dinner',       'Abendessen',      'Dinner',          ARRAY['food'],       true),
  ('wash_hands',   'Hände waschen',   'Wash hands',      ARRAY['hygiene'],    true),
  ('brush_teeth',  'Zähne putzen',    'Brush teeth',     ARRAY['hygiene'],    true),
  ('get_dressed',  'Anziehen',        'Get dressed',     ARRAY['routine'],    true),
  ('school',       'Schule',          'School',          ARRAY['day'],        true),
  ('homework',     'Hausaufgaben',    'Homework',        ARRAY['day'],        true),
  ('quiet_break',  'Pause',           'Quiet break',     ARRAY['regulation'], true),
  ('play_outside', 'Draußen spielen', 'Play outside',    ARRAY['play'],       true),
  ('bedtime',      'Schlafen gehen',  'Bedtime',         ARRAY['night'],      true)
ON CONFLICT (concept_key) DO NOTHING;

-- Starter system activities (owned by the system family) so a fresh self-hosted
-- instance immediately has plannable activities out of the box.
INSERT INTO public.activity_concepts (
  id, family_id, concept_key, label, category, is_bedtime, flow_choice_released,
  start_feel, after_battery, energy_step_v2, afterglow_tendency, default_estimated_duration_minutes
) VALUES
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000000', 'breakfast',    'Frühstück',       'food',       false, false, 'easy',    'recovered', 'charge1', 'none', 20),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000000', 'lunch',        'Mittagessen',     'food',       false, false, 'easy',    'recovered', 'charge1', 'none', 25),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000000', 'dinner',       'Abendessen',      'food',       false, false, 'easy',    'recovered', 'charge1', 'none', 25),
  ('10000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000000', 'wash_hands',   'Hände waschen',   'hygiene',    false, false, 'okay',    'same',      'neutral', 'none',  5),
  ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000000', 'brush_teeth',  'Zähne putzen',    'hygiene',    false, false, 'resists', 'tired',     'drain1',  'may',   5),
  ('10000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000000', 'get_dressed',  'Anziehen',        'routine',    false, false, 'resists', 'tired',     'drain1',  'may',  10),
  ('10000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000000', 'school',       'Schule',          'day',        false, false, 'resists', 'empty',     'drain2',  'may', 240),
  ('10000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000000', 'homework',     'Hausaufgaben',    'day',        false, false, 'resists', 'tired',     'drain1',  'may',  30),
  ('10000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000000', 'quiet_break',  'Pause',           'regulation', false, true,  'easy',    'charged',   'charge2', 'none', 15),
  ('10000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000000', 'play_outside', 'Draußen spielen', 'play',       false, false, 'loves',   'recovered', 'charge1', 'none', 45),
  ('10000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000000', 'bedtime',      'Schlafen gehen',  'night',      true,  false, 'okay',    'recovered', 'charge1', 'none', 30)
ON CONFLICT (id) DO NOTHING;

-- Matching "Klar" symbol_assets metadata rows (upload matching .webp/.png via scripts/seed-klar-storage.ts)
INSERT INTO public.symbol_assets (family_id, symbol_set_id, activity_concept_id, storage_path, alt_text, content_type)
SELECT
  '00000000-0000-4000-8000-000000000000'::uuid,
  '7802efb5-8f5b-427d-b70b-4f059e6fdb47'::uuid,
  ac.id,
  '7802efb5-8f5b-427d-b70b-4f059e6fdb47/' || ac.concept_key || '.webp',
  ac.label,
  'ai_based'::public.symbol_content_type
FROM public.activity_concepts ac
WHERE ac.family_id = '00000000-0000-4000-8000-000000000000'::uuid
ON CONFLICT DO NOTHING;