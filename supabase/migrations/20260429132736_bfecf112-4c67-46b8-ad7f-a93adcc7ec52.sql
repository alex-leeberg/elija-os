REVOKE ALL ON FUNCTION public.replace_today_planner_queue(uuid, jsonb, uuid, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.replace_today_planner_queue(uuid, jsonb, uuid, date) FROM anon;
REVOKE ALL ON FUNCTION public.replace_today_planner_queue(uuid, jsonb, uuid, date) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.replace_today_planner_queue(uuid, jsonb, uuid, date) TO service_role;