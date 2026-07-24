REVOKE EXECUTE ON FUNCTION public.is_family_member(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.can_manage_family(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, uuid, public.app_role) FROM anon;