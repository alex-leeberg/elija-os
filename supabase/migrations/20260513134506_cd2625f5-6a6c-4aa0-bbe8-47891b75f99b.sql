GRANT EXECUTE ON FUNCTION public.is_family_member(uuid) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_family(uuid) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, uuid, public.app_role) TO authenticated, anon;