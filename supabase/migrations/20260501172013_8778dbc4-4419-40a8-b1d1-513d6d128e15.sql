ALTER TABLE public.activity_concepts
ADD COLUMN IF NOT EXISTS priority integer NOT NULL DEFAULT 0;