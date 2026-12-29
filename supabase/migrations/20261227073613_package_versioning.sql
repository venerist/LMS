-- Phase 3 — Exam package versioning & scoring profiles
-- Safe to run after 20261227073606_phase1_foundation_fixes.sql.

create table if not exists public.scoring_profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  version integer not null default 1 check (version > 0),
  rules jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (name, version)
);

create table if not exists public.exam_package_versions (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.exam_packages(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  scoring_profile_id uuid references public.scoring_profiles(id),
  duration_seconds integer not null check (duration_seconds between 60 and 14400),
  show_explanation_after_submit boolean not null default false,
  question_snapshot jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (package_id, version_number)
);

-- Add optional version and explanation settings without breaking existing rows.
alter table public.exam_packages
  add column if not exists scoring_profile_id uuid references public.scoring_profiles(id),
  add column if not exists current_version_id uuid references public.exam_package_versions(id),
  add column if not exists show_explanation_after_submit boolean not null default false;

alter table public.exam_attempts
  add column if not exists package_version_id uuid references public.exam_package_versions(id);

create index if not exists idx_package_versions_package
  on public.exam_package_versions(package_id, version_number desc);
create index if not exists idx_attempts_package_version
  on public.exam_attempts(package_version_id);

-- RLS
alter table public.scoring_profiles enable row level security;
alter table public.exam_package_versions enable row level security;

create policy "scoring profiles admin read" on public.scoring_profiles
  for select to authenticated using (public.is_admin());

create policy "package versions admin read" on public.exam_package_versions
  for select to authenticated using (public.is_admin());

-- Keep write privileges restricted to server-side admin endpoints / RPCs.
revoke all on public.scoring_profiles from anon, authenticated;
grant select on public.scoring_profiles to authenticated;

revoke all on public.exam_package_versions from anon, authenticated;
grant select on public.exam_package_versions to authenticated;
