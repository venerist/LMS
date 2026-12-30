-- CSV Question Import History (admin-only audit & error reporting).
-- Safe to apply on top of the existing internal LMS schema without altering exam/scoring tables.

create table if not exists public.question_import_history (
  id uuid primary key default gen_random_uuid(),
  filename text not null,
  actor_user_id uuid references auth.users(id) on delete set null,
  import_mode text not null default 'strict' check (import_mode in ('strict', 'partial')),
  status text not null check (status in ('completed', 'partial', 'rejected', 'failed')),
  total_rows integer not null default 0 check (total_rows >= 0),
  valid_rows integer not null default 0 check (valid_rows >= 0),
  invalid_rows integer not null default 0 check (invalid_rows >= 0),
  duplicate_rows integer not null default 0 check (duplicate_rows >= 0),
  imported_rows integer not null default 0 check (imported_rows >= 0),
  error_report jsonb not null default '[]'::jsonb,
  duplicate_report jsonb not null default '[]'::jsonb,
  storage_path text,
  created_at timestamptz not null default now()
);

create index if not exists idx_question_import_history_created
  on public.question_import_history (created_at desc);

create index if not exists idx_question_import_history_actor
  on public.question_import_history (actor_user_id);

alter table public.question_import_history enable row level security;

drop policy if exists "import history admin read" on public.question_import_history;
create policy "import history admin read" on public.question_import_history
  for select to authenticated using (public.is_admin());

revoke all on public.question_import_history from anon, authenticated;
grant select on public.question_import_history to authenticated;
