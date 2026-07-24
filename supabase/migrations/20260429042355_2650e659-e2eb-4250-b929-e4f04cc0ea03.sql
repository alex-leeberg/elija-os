revoke execute on function public.is_family_member(uuid) from public, anon, authenticated;
revoke execute on function public.has_role(uuid, uuid, public.app_role) from public, anon, authenticated;
revoke execute on function public.can_manage_family(uuid) from public, anon, authenticated;