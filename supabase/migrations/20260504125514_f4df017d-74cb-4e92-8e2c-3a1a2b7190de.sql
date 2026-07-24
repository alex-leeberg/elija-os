-- Phase 8.3: pgvector RAG memory for the Bear-Brother
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.memory_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  source_type text NOT NULL, -- 'day_index' | 'document' | 'logbook' | 'family_event'
  source_id uuid,
  source_date date,
  content text NOT NULL,
  embedding vector(768), -- google text-embedding-004 = 768 dims
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  embedding_model text NOT NULL DEFAULT 'google/text-embedding-004',
  content_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  is_deleted boolean NOT NULL DEFAULT false
);

CREATE UNIQUE INDEX IF NOT EXISTS memory_chunks_family_source_hash_idx
  ON public.memory_chunks (family_id, source_type, source_id, content_hash)
  WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS memory_chunks_family_date_idx
  ON public.memory_chunks (family_id, source_date DESC)
  WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS memory_chunks_embedding_idx
  ON public.memory_chunks
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

ALTER TABLE public.memory_chunks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Family members can view memory chunks"
  ON public.memory_chunks
  FOR SELECT
  TO authenticated
  USING (is_family_member(family_id) AND is_deleted = false);

-- Writes are server-only (service role bypasses RLS); no INSERT/UPDATE policy needed.

-- Cosine similarity search RPC
CREATE OR REPLACE FUNCTION public.match_memory_chunks(
  _family_id uuid,
  _query_embedding vector(768),
  _match_count integer DEFAULT 8,
  _from_date date DEFAULT NULL,
  _to_date date DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  source_type text,
  source_id uuid,
  source_date date,
  content text,
  metadata jsonb,
  similarity float
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    mc.id,
    mc.source_type,
    mc.source_id,
    mc.source_date,
    mc.content,
    mc.metadata,
    1 - (mc.embedding <=> _query_embedding) AS similarity
  FROM public.memory_chunks mc
  WHERE mc.family_id = _family_id
    AND mc.is_deleted = false
    AND mc.embedding IS NOT NULL
    AND (_from_date IS NULL OR mc.source_date >= _from_date)
    AND (_to_date IS NULL OR mc.source_date <= _to_date)
  ORDER BY mc.embedding <=> _query_embedding
  LIMIT GREATEST(1, LEAST(_match_count, 50));
$$;

CREATE TRIGGER trg_memory_chunks_updated_at
  BEFORE UPDATE ON public.memory_chunks
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();