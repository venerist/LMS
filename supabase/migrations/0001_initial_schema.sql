-- Learning Hub starter schema
-- Apply with Supabase CLI or SQL Editor. Review before production use.

create extension if not exists pgcrypto;

create type public.app_role as enum ('student', 'admin');
create type public.exam_status as enum ('draft', 'published', 'archived');
create type public.attempt_status as enum ('in_progress', 'submitted', 'expired');

create type public.entitlement_status as enum ('active', 'expired', 'revoked');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'student',
  created_at timestamptz not null default now()
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null
);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id),
  name text not null,
  slug text not null,
  unique(subject_id, slug)
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id),
  topic_id uuid references public.topics(id),
  question_text text not null,
  question_image_path text,
  difficulty smallint check (difficulty between 1 and 5),
  points numeric(8,2) not null default 1 check (points >= 0),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  option_label char(1) not null check (option_label between 'A' and 'E'),
  option_text text not null,
  unique(question_id, option_label),
  unique(question_id, id)
);

-- Never grant SELECT on this table to anon/authenticated.
create table public.question_answer_keys (
  question_id uuid primary key references public.questions(id) on delete cascade,
  correct_option_id uuid not null,
  explanation text,
  constraint answer_key_option_fk
    foreign key (question_id, correct_option_id)
    references public.question_options(question_id, id)
);

create table public.exam_packages (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  duration_seconds integer not null default 6000 check (duration_seconds between 60 and 14400),
  is_free boolean not null default false,
  status public.exam_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.exam_package_questions (
  package_id uuid not null references public.exam_packages(id) on delete cascade,
  question_id uuid not null references public.questions(id),
  position integer not null check (position > 0),
  primary key(package_id, question_id),
  unique(package_id, position)
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_code text not null,
  status public.entitlement_status not null default 'active',
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  payment_provider text,
  provider_reference text,
  created_at timestamptz not null default now()
);

create table public.package_entitlements (
  user_id uuid not null references auth.users(id) on delete cascade,
  package_id uuid not null references public.exam_packages(id) on delete cascade,
  granted_by text not null default 'subscription',
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  primary key(user_id, package_id)
);

create table public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  package_id uuid not null references public.exam_packages(id),
  status public.attempt_status not null default 'in_progress',
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  submitted_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.exam_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id),
  selected_option_id uuid,
  answered_at timestamptz not null default now(),
  unique(attempt_id, question_id),
  foreign key(question_id, selected_option_id)
    references public.question_options(question_id, id)
);

create table public.exam_results (
  attempt_id uuid primary key references public.exam_attempts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  total_score numeric(10,2) not null default 0,
  correct_count integer not null default 0,
  answered_count integer not null default 0,
  calculated_at timestamptz not null default now()
);

create table public.admin_audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_questions_subject_status on public.questions(subject_id, status);
create index idx_topics_subject on public.topics(subject_id);
create index idx_package_questions_position on public.exam_package_questions(package_id, position);
create index idx_attempts_user_created on public.exam_attempts(user_id, created_at desc);
create index idx_attempts_status_expiry on public.exam_attempts(status, expires_at);
create index idx_answers_attempt on public.exam_answers(attempt_id);
create index idx_subscriptions_user_status on public.subscriptions(user_id, status, ends_at);

-- Categories are created by administrators; no domain-specific defaults are seeded.

-- Profile bootstrap
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.profiles(id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', 'Peserta'))
  on conflict (id) do nothing;

  insert into public.user_roles(user_id, role)
  values (new.id, 'student')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Helper: role lookup. Keep search_path fixed.
create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;

-- Entitlement check
create or replace function public.can_access_package(p_package_id uuid, p_user_id uuid)
returns boolean language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.exam_packages p
    where p.id = p_package_id and p.status = 'published' and (
      p.is_free or exists (
        select 1 from public.package_entitlements e
        where e.package_id = p.id and e.user_id = p_user_id
          and (e.expires_at is null or e.expires_at > now())
      )
    )
  );
$$;

-- Start exam securely; returns only attempt metadata.
create or replace function public.start_exam_attempt(p_package_id uuid)
returns jsonb language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.exam_attempts;
  v_duration integer;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;
  if not public.can_access_package(p_package_id, v_uid) then raise exception 'package unavailable'; end if;

  select duration_seconds into v_duration
  from public.exam_packages
  where id = p_package_id and status = 'published';

  if v_duration is null then raise exception 'package unavailable'; end if;

  insert into public.exam_attempts(user_id, package_id, expires_at)
  values (v_uid, p_package_id, now() + make_interval(secs => v_duration))
  returning * into v_attempt;

  return jsonb_build_object(
    'id', v_attempt.id,
    'started_at', v_attempt.started_at,
    'expires_at', v_attempt.expires_at,
    'status', v_attempt.status
  );
end;
$$;


-- Return question content/options only for the caller's active attempt.
-- Answer keys and explanations are intentionally excluded before submission.
create or replace function public.get_attempt_questions(p_attempt_id uuid)
returns jsonb language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.exam_attempts;
  v_payload jsonb;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;

  select * into v_attempt
  from public.exam_attempts
  where id = p_attempt_id and user_id = v_uid
  for share;

  if not found or v_attempt.status <> 'in_progress' or v_attempt.expires_at <= now() then
    raise exception 'attempt unavailable';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'question_id', q.id,
      'subject', s.code,
      'position', pq.position,
      'question_text', q.question_text,
      'question_image_path', q.question_image_path,
      'options', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', o.id,
          'label', o.option_label,
          'text', o.option_text
        ) order by o.option_label), '[]'::jsonb)
        from public.question_options o
        where o.question_id = q.id
      )
    ) order by pq.position
  ), '[]'::jsonb)
  into v_payload
  from public.exam_package_questions pq
  join public.questions q on q.id = pq.question_id and q.status = 'published'
  join public.subjects s on s.id = q.subject_id
  where pq.package_id = v_attempt.package_id;

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'expires_at', v_attempt.expires_at,
    'questions', v_payload
  );
end;
$$;

-- Upsert answer only when attempt belongs to caller and is still active.
create or replace function public.save_exam_answer(
  p_attempt_id uuid, p_question_id uuid, p_option_id uuid
) returns boolean language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'unauthorized'; end if;

  if not exists (
    select 1 from public.exam_attempts a
    join public.exam_package_questions pq on pq.package_id = a.package_id
    where a.id = p_attempt_id and a.user_id = v_uid
      and a.status = 'in_progress' and a.expires_at > now()
      and pq.question_id = p_question_id
  ) then raise exception 'attempt unavailable'; end if;

  if p_option_id is not null and not exists (
    select 1 from public.question_options o
    where o.id = p_option_id and o.question_id = p_question_id
  ) then raise exception 'invalid option'; end if;

  insert into public.exam_answers(attempt_id, question_id, selected_option_id)
  values (p_attempt_id, p_question_id, p_option_id)
  on conflict (attempt_id, question_id)
  do update set selected_option_id = excluded.selected_option_id, answered_at = now();

  return true;
end;
$$;

-- Submission calculates score from server-side answer keys.
create or replace function public.submit_exam_attempt(p_attempt_id uuid)
returns jsonb language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.exam_attempts;
  v_total numeric(10,2) := 0;
  v_correct integer := 0;
  v_answered integer := 0;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;

  select * into v_attempt
  from public.exam_attempts
  where id = p_attempt_id and user_id = v_uid
  for update;

  if not found then raise exception 'attempt unavailable'; end if;

  -- Idempotent response for already finalized attempts.
  if v_attempt.status in ('submitted','expired') then
    return (select jsonb_build_object(
      'attempt_id', r.attempt_id, 'total', r.total_score
    ) from public.exam_results r where r.attempt_id = p_attempt_id);
  end if;

  if now() < v_attempt.expires_at then
    update public.exam_attempts set status = 'submitted', submitted_at = now()
    where id = p_attempt_id;
  else
    update public.exam_attempts set status = 'expired', submitted_at = now()
    where id = p_attempt_id;
  end if;

  select
    coalesce(sum(case
      when a.selected_option_id = k.correct_option_id then coalesce(q.points, 1)
      else 0
    end), 0),
    count(*) filter (where a.selected_option_id = k.correct_option_id),
    count(*) filter (where a.selected_option_id is not null)
  into v_total, v_correct, v_answered
  from public.exam_package_questions pq
  join public.questions q on q.id = pq.question_id
  join public.subjects s on s.id = q.subject_id
  left join public.exam_answers a on a.attempt_id = p_attempt_id and a.question_id = q.id
  left join public.question_answer_keys k on k.question_id = q.id
  left join public.question_options o
    on o.id = a.selected_option_id and o.question_id = q.id
  where pq.package_id = v_attempt.package_id;

  insert into public.exam_results(
    attempt_id, user_id, total_score, correct_count, answered_count
  ) values (
    p_attempt_id, v_uid, v_total, v_correct, v_answered
  )
  on conflict (attempt_id) do nothing;

  return jsonb_build_object(
    'attempt_id', p_attempt_id,
    'total', v_total,
    'answered', v_answered
  );
end;
$$;

-- RLS
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.subjects enable row level security;
alter table public.topics enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.question_answer_keys enable row level security;
alter table public.exam_packages enable row level security;
alter table public.exam_package_questions enable row level security;
alter table public.subscriptions enable row level security;
alter table public.package_entitlements enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.exam_answers enable row level security;
alter table public.exam_results enable row level security;
alter table public.admin_audit_logs enable row level security;

create policy "profile read own or admin" on public.profiles
for select to authenticated using (id = (select auth.uid()) or public.is_admin());
create policy "profile update own" on public.profiles
for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "role read own or admin" on public.user_roles
for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());

create policy "subjects visible" on public.subjects
for select to authenticated using (true);
create policy "topics visible" on public.topics
for select to authenticated using (true);

-- Learner question reads are served only through get_attempt_questions().
-- This prevents authenticated clients from enumerating the published question bank.
-- Admin CRUD is intentionally deferred to trusted server-side admin endpoints.

create policy "published packages visible" on public.exam_packages
for select to authenticated using (status = 'published' or public.is_admin());
create policy "subscription read own" on public.subscriptions
for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy "entitlements read own" on public.package_entitlements
for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());

create policy "attempt read own" on public.exam_attempts
for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy "answers read own" on public.exam_answers
for select to authenticated using (
  exists (select 1 from public.exam_attempts a where a.id = attempt_id and a.user_id = (select auth.uid()))
  or public.is_admin()
);
create policy "results read own" on public.exam_results
for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());

create policy "audit admin only" on public.admin_audit_logs
for select to authenticated using (public.is_admin());

-- No client-side write policies for attempts, answers, entitlements, results or answer keys.
-- Writes are performed through tightly scoped RPCs or trusted server-side admin functions.

revoke all on public.question_answer_keys from anon, authenticated;
revoke all on public.questions from anon, authenticated;
revoke all on public.question_options from anon, authenticated;
revoke all on public.exam_package_questions from anon, authenticated;
revoke all on public.exam_results from anon;
revoke all on public.exam_attempts from anon;
revoke all on public.exam_answers from anon;
revoke all on public.package_entitlements from anon, authenticated;
revoke all on public.subscriptions from anon, authenticated;

grant execute on function public.start_exam_attempt(uuid) to authenticated;
grant execute on function public.get_attempt_questions(uuid) to authenticated;
grant execute on function public.save_exam_answer(uuid, uuid, uuid) to authenticated;
grant execute on function public.submit_exam_attempt(uuid) to authenticated;
grant execute on function public.is_admin() to authenticated;
