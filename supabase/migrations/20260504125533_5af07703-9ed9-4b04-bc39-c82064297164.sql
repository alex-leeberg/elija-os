REVOKE ALL ON FUNCTION public.match_memory_chunks(uuid, vector, integer, date, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.match_memory_chunks(uuid, vector, integer, date, date) FROM authenticated;
REVOKE ALL ON FUNCTION public.match_memory_chunks(uuid, vector, integer, date, date) FROM anon;
GRANT EXECUTE ON FUNCTION public.match_memory_chunks(uuid, vector, integer, date, date) TO service_role;