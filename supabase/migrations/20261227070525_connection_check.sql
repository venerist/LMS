create table public.todos (
  id bigint generated always as identity primary key,
  title text not null
);

insert into public.todos (title)
values ('Supabase connection check');

alter table public.todos enable row level security;

create policy "Anyone can read connection check todo"
on public.todos
for select
to anon
using (true);

grant select on public.todos to anon;
