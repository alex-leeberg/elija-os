
REVOKE ALL ON FUNCTION public.rollup_health_minute() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.purge_health_raw() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rollup_health_daily() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.close_out_activity_biometrics() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._trg_health_stamp_active_activity() FROM PUBLIC, anon, authenticated;
