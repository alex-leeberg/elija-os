
REVOKE EXECUTE ON FUNCTION public.refresh_day_index(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_refresh_day_index() FROM PUBLIC, anon, authenticated;
