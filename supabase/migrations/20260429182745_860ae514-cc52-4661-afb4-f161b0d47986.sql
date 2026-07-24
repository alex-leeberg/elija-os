ALTER TABLE public.activity_concepts
ADD COLUMN IF NOT EXISTS activity_prompt text NULL;

ALTER TABLE public.symbol_sets
ADD COLUMN IF NOT EXISTS design_prompt text NULL;