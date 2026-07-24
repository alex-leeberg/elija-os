insert into storage.buckets (id, name, public)
values ('brand-assets', 'brand-assets', true)
on conflict (id) do nothing;

create policy "brand-assets public read"
on storage.objects for select
using (bucket_id = 'brand-assets');

create policy "brand-assets admin insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'brand-assets'
  and public.has_role(auth.uid(), ((storage.foldername(name))[1])::uuid, 'admin'::public.app_role)
);

create policy "brand-assets admin update"
on storage.objects for update to authenticated
using (
  bucket_id = 'brand-assets'
  and public.has_role(auth.uid(), ((storage.foldername(name))[1])::uuid, 'admin'::public.app_role)
);

create policy "brand-assets admin delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'brand-assets'
  and public.has_role(auth.uid(), ((storage.foldername(name))[1])::uuid, 'admin'::public.app_role)
);

alter table public.family_settings
  add column if not exists brand_logo_url text;