-- Phase 5 — Versioned scoring, per-subject breakdown, and protected result review
-- Safe to run after 20261227073620_assessment_engine_hardening.sql.

-- 1. Optional weight per option (e.g., PRACTICAL choices 1..5). NULL uses binary correct/incorrect scoring.
alter table public.question_options
  add column if not exists option_weight numeric(8,2) check (option_weight >= 0);

-- 2. Extend exam_results with immutable snapshot metadata.
alter table public.exam_results
  add column if not exists scoring_profile_id uuid references public.scoring_profiles(id),
  add column if not exists subject_breakdown jsonb not null default '{}'::jsonb;

-- 3. Update submit_exam_attempt to compute per-subject breakdown and weighted option scores atomically.
create or replace function public.submit_exam_attempt(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.exam_attempts;
  v_scoring_profile_id uuid;
  v_total numeric(10,2) := 0;
  v_correct integer := 0;
  v_answered integer := 0;
  v_breakdown jsonb := '{}'::jsonb;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;

  select * into v_attempt
  from public.exam_attempts
  where id = p_attempt_id and user_id = v_uid
  for update;

  if not found then raise exception 'attempt unavailable'; end if;

  -- Idempotent response for already finalized attempts.
  if v_attempt.status in ('submitted', 'expired') then
    return (
      select jsonb_build_object(
        'attempt_id', r.attempt_id,
        'total_score', r.total_score,
        'correct_count', r.correct_count,
        'answered_count', r.answered_count,
        'subject_breakdown', r.subject_breakdown,
        'status', v_attempt.status
      )
      from public.exam_results r
      where r.attempt_id = p_attempt_id
    );
  end if;

  if now() < v_attempt.expires_at then
    update public.exam_attempts set status = 'submitted', submitted_at = now()
    where id = p_attempt_id;
    v_attempt.status := 'submitted';
  else
    update public.exam_attempts set status = 'expired', submitted_at = now()
    where id = p_attempt_id;
    v_attempt.status := 'expired';
  end if;

  select coalesce(v.scoring_profile_id, p.scoring_profile_id)
  into v_scoring_profile_id
  from public.exam_packages p
  left join public.exam_package_versions v on v.id = v_attempt.package_version_id
  where p.id = v_attempt.package_id;

  with per_question as (
    select
      s.code as subject_code,
      a.selected_option_id,
      k.correct_option_id,
      case
        when a.selected_option_id is null then 0::numeric(10,2)
        when o.option_weight is not null then o.option_weight::numeric(10,2)
        when a.selected_option_id = k.correct_option_id then coalesce(q.points, 5)::numeric(10,2)
        else 0::numeric(10,2)
      end as earned_score,
      (a.selected_option_id = k.correct_option_id) as is_correct
    from public.exam_package_questions pq
    join public.questions q on q.id = pq.question_id
    join public.subjects s on s.id = q.subject_id
    left join public.exam_answers a on a.attempt_id = p_attempt_id and a.question_id = q.id
    left join public.question_answer_keys k on k.question_id = q.id
    left join public.question_options o on o.id = a.selected_option_id and o.question_id = q.id
    where pq.package_id = v_attempt.package_id
  ),
  per_subject as (
    select
      subject_code,
      coalesce(sum(earned_score), 0)::numeric(10,2) as score,
      count(*) filter (where is_correct) as correct_count,
      count(*) filter (where selected_option_id is not null) as answered_count,
      count(*) as total_questions
    from per_question
    group by subject_code
  )
  select
    coalesce(sum(score), 0),
    coalesce(sum(correct_count), 0),
    coalesce(sum(answered_count), 0),
    coalesce(
      jsonb_object_agg(
        subject_code,
        jsonb_build_object(
          'score', score,
          'correct_count', correct_count,
          'answered_count', answered_count,
          'total_questions', total_questions
        )
      ),
      '{}'::jsonb
    )
  into v_total, v_correct, v_answered, v_breakdown
  from per_subject;

  insert into public.exam_results(
    attempt_id, user_id, scoring_profile_id, total_score,
    correct_count, answered_count, subject_breakdown
  ) values (
    p_attempt_id, v_uid, v_scoring_profile_id, v_total,
    v_correct, v_answered, v_breakdown
  )
  on conflict (attempt_id) do nothing;

  return jsonb_build_object(
    'attempt_id', p_attempt_id,
    'total_score', v_total,
    'correct_count', v_correct,
    'answered_count', v_answered,
    'subject_breakdown', v_breakdown,
    'status', v_attempt.status
  );
end;
$$;

-- 4. Protected result reader with optional explanations gated by package version policy.
create or replace function public.get_exam_result(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := public.is_admin();
  v_attempt public.exam_attempts;
  v_result public.exam_results;
  v_show_explanation boolean := false;
  v_review jsonb := '[]'::jsonb;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;

  select * into v_attempt
  from public.exam_attempts
  where id = p_attempt_id;

  if not found or (v_attempt.user_id <> v_uid and not v_is_admin) then
    raise exception 'result unavailable';
  end if;

  if v_attempt.status = 'in_progress' then
    raise exception 'attempt not finalized';
  end if;

  select * into v_result
  from public.exam_results
  where attempt_id = p_attempt_id;

  if not found then raise exception 'result unavailable'; end if;

  select coalesce(v.show_explanation_after_submit, p.show_explanation_after_submit, false)
  into v_show_explanation
  from public.exam_packages p
  left join public.exam_package_versions v on v.id = v_attempt.package_version_id
  where p.id = v_attempt.package_id;

  if v_show_explanation or v_is_admin then
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'subject', s.code,
        'position', pq.position,
        'selected_option_id', a.selected_option_id,
        'correct_option_id', k.correct_option_id,
        'is_correct', (a.selected_option_id = k.correct_option_id),
        'explanation', k.explanation
      ) order by pq.position
    ), '[]'::jsonb)
    into v_review
    from public.exam_package_questions pq
    join public.questions q on q.id = pq.question_id
    join public.subjects s on s.id = q.subject_id
    left join public.exam_answers a on a.attempt_id = p_attempt_id and a.question_id = q.id
    left join public.question_answer_keys k on k.question_id = q.id
    where pq.package_id = v_attempt.package_id;
  end if;

  return jsonb_build_object(
    'attempt_id', v_result.attempt_id,
    'package_id', v_attempt.package_id,
    'status', v_attempt.status,
    'total_score', v_result.total_score,
    'correct_count', v_result.correct_count,
    'answered_count', v_result.answered_count,
    'subject_breakdown', v_result.subject_breakdown,
    'calculated_at', v_result.calculated_at,
    'show_explanation', (v_show_explanation or v_is_admin),
    'review', v_review
  );
end;
$$;

grant execute on function public.submit_exam_attempt(uuid) to authenticated;
grant execute on function public.get_exam_result(uuid) to authenticated;
