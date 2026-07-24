drop policy if exists "Authenticated users can create initial own role" on public.user_roles;

create policy "Users can create roles only for owned or administered families"
on public.user_roles
for insert
to authenticated
with check (
  created_by = auth.uid()
  and (
    exists (
      select 1
      from public.families
      where families.id = user_roles.family_id
        and families.created_by = auth.uid()
        and families.is_deleted = false
    )
    or public.has_role(auth.uid(), family_id, 'admin')
  )
);