-- Private question image storage. Published exam images are signed only after
-- get_attempt_questions confirms attempt ownership in the authenticated RPC.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('question-media', 'question-media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "question media admin read" on storage.objects;
create policy "question media admin read" on storage.objects
for select to authenticated
using (bucket_id = 'question-media' and exists (
  select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'admin'
));

drop policy if exists "question media admin insert" on storage.objects;
create policy "question media admin insert" on storage.objects
for insert to authenticated
with check (bucket_id = 'question-media' and exists (
  select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'admin'
));

drop policy if exists "question media admin update" on storage.objects;
create policy "question media admin update" on storage.objects
for update to authenticated
using (bucket_id = 'question-media' and exists (
  select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'admin'
))
with check (bucket_id = 'question-media' and exists (
  select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'admin'
));

drop policy if exists "question media admin delete" on storage.objects;
create policy "question media admin delete" on storage.objects
for delete to authenticated
using (bucket_id = 'question-media' and exists (
  select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'admin'
));
