-- Newly created Auth users remain unapproved until an admin assigns a role.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles(id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', 'Peserta'))
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function public.can_access_package(p_package_id uuid, p_user_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select p_user_id = auth.uid()
    and exists (select 1 from public.user_roles r where r.user_id = p_user_id)
    and exists (
      select 1 from public.exam_packages p
      where p.id = p_package_id and p.status = 'published'
    );
$$;

drop policy if exists "subjects visible" on public.subjects;
create policy "subjects visible to internal users" on public.subjects
  for select to authenticated using (
    exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()))
  );

drop policy if exists "topics visible" on public.topics;
create policy "topics visible to internal users" on public.topics
  for select to authenticated using (
    exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()))
  );

drop policy if exists "published packages visible" on public.exam_packages;
create policy "published packages visible to internal users" on public.exam_packages
  for select to authenticated using (
    public.is_admin() or (
      status = 'published'
      and exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()))
    )
  );
