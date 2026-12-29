-- Phase 1 — Foundation & RLS alignment
-- Safe to run after 20261227073542_initial_schema.sql.

-- 1. Align SELECT grants with existing RLS policies on subscriptions and package_entitlements.
--    Clients remain read-only; writes stay restricted to trusted server/admin paths.
grant select on public.subscriptions to authenticated;
grant select on public.package_entitlements to authenticated;

-- 2. Harden admin_audit_logs table privileges (read-only for authenticated admins via RLS).
revoke all on public.admin_audit_logs from anon, authenticated;
grant select on public.admin_audit_logs to authenticated;

-- 3. Automatic updated_at maintenance for mutable tables.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute procedure public.set_updated_at();

drop trigger if exists trg_questions_updated_at on public.questions;
create trigger trg_questions_updated_at
before update on public.questions
for each row execute procedure public.set_updated_at();

-- 4. Keep answer-key and question tables completely revoked from client roles (idempotent check).
revoke all on public.question_answer_keys from anon, authenticated;
revoke all on public.questions from anon, authenticated;
revoke all on public.question_options from anon, authenticated;
revoke all on public.exam_package_questions from anon, authenticated;
