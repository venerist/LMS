-- Phase 7 — Production hardening: RPC execute privileges, version snapshot immutability, and race safety
-- Safe to run after 20261227073701_payments_and_entitlements.sql.

-- 1. Lock down default PUBLIC/anon EXECUTE privileges on all SECURITY DEFINER / trigger functions.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
-- Prevent direct RPC probing of another user's package entitlement; callable internally by start_exam_attempt.
revoke all on function public.can_access_package(uuid, uuid) from public, anon, authenticated;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

revoke all on function public.start_exam_attempt(uuid) from public, anon;
grant execute on function public.start_exam_attempt(uuid) to authenticated;

-- 2. Resolve question composition from immutable exam_package_versions.question_snapshot
--    whenever package_version_id is bound; fall back to live exam_package_questions for legacy attempts.
create or replace function public.get_attempt_questions(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.exam_attempts;
  v_snapshot jsonb;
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

  if v_attempt.package_version_id is not null then
    select question_snapshot into v_snapshot
    from public.exam_package_versions
    where id = v_attempt.package_version_id;
  end if;

  if v_snapshot is not null and jsonb_array_length(v_snapshot) > 0 then
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'subject', s.code,
        'position', snap.position,
        'question_text', q.question_text,
        'question_image_path', q.question_image_path,
        'selected_option_id', ans.selected_option_id,
        'options', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', o.id,
            'label', o.option_label,
            'text', o.option_text
          ) order by o.option_label), '[]'::jsonb)
          from public.question_options o
          where o.question_id = q.id
        )
      ) order by snap.position
    ), '[]'::jsonb)
    into v_payload
    from jsonb_to_recordset(v_snapshot) as snap(question_id uuid, position integer)
    join public.questions q on q.id = snap.question_id
    join public.subjects s on s.id = q.subject_id
    left join public.exam_answers ans
      on ans.attempt_id = v_attempt.id and ans.question_id = q.id;
  else
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'subject', s.code,
        'position', pq.position,
        'question_text', q.question_text,
        'question_image_path', q.question_image_path,
        'selected_option_id', ans.selected_option_id,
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
    left join public.exam_answers ans
      on ans.attempt_id = v_attempt.id and ans.question_id = q.id
    where pq.package_id = v_attempt.package_id;
  end if;

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'package_id', v_attempt.package_id,
    'started_at', v_attempt.started_at,
    'expires_at', v_attempt.expires_at,
    'server_time', now(),
    'questions', v_payload
  );
end;
$$;

revoke all on function public.get_attempt_questions(uuid) from public, anon;
grant execute on function public.get_attempt_questions(uuid) to authenticated;

-- 3. Lock attempt row FOR SHARE during save_exam_answer to prevent race with concurrent submit_exam_attempt,
--    and validate question membership against the attempt's immutable version snapshot when present.
create or replace function public.save_exam_answer(
  p_attempt_id uuid, p_question_id uuid, p_option_id uuid
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.exam_attempts;
  v_snapshot jsonb;
  v_valid_question boolean := false;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;

  select * into v_attempt
  from public.exam_attempts
  where id = p_attempt_id and user_id = v_uid
  for share;

  if not found or v_attempt.status <> 'in_progress' or v_attempt.expires_at <= now() then
    raise exception 'attempt unavailable';
  end if;

  if v_attempt.package_version_id is not null then
    select question_snapshot into v_snapshot
    from public.exam_package_versions
    where id = v_attempt.package_version_id;
  end if;

  if v_snapshot is not null and jsonb_array_length(v_snapshot) > 0 then
    select exists (
      select 1
      from jsonb_to_recordset(v_snapshot) as snap(question_id uuid, position integer)
      where snap.question_id = p_question_id
    ) into v_valid_question;
  else
    select exists (
      select 1
      from public.exam_package_questions pq
      where pq.package_id = v_attempt.package_id and pq.question_id = p_question_id
    ) into v_valid_question;
  end if;

  if not v_valid_question then raise exception 'question not in package'; end if;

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

revoke all on function public.save_exam_answer(uuid, uuid, uuid) from public, anon;
grant execute on function public.save_exam_answer(uuid, uuid, uuid) to authenticated;

-- 4. Update submit_exam_attempt to score against the attempt's immutable version snapshot when present.
create or replace function public.submit_exam_attempt(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.exam_attempts;
  v_snapshot jsonb;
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

  select coalesce(v.scoring_profile_id, p.scoring_profile_id), v.question_snapshot
  into v_scoring_profile_id, v_snapshot
  from public.exam_packages p
  left join public.exam_package_versions v on v.id = v_attempt.package_version_id
  where p.id = v_attempt.package_id;

  with pkg_questions as (
    select snap.question_id
    from jsonb_to_recordset(v_snapshot) as snap(question_id uuid, position integer)
    where v_snapshot is not null and jsonb_array_length(v_snapshot) > 0
    union all
    select pq.question_id
    from public.exam_package_questions pq
    where (v_snapshot is null or jsonb_array_length(v_snapshot) = 0)
      and pq.package_id = v_attempt.package_id
  ),
  per_question as (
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
    from pkg_questions pq
    join public.questions q on q.id = pq.question_id
    join public.subjects s on s.id = q.subject_id
    left join public.exam_answers a on a.attempt_id = p_attempt_id and a.question_id = q.id
    left join public.question_answer_keys k on k.question_id = q.id
    left join public.question_options o on o.id = a.selected_option_id and o.question_id = q.id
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

revoke all on function public.submit_exam_attempt(uuid) from public, anon;
grant execute on function public.submit_exam_attempt(uuid) to authenticated;

-- 5. Update get_exam_result to review questions against the attempt's immutable version snapshot when present.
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
  v_snapshot jsonb;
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

  select coalesce(v.show_explanation_after_submit, p.show_explanation_after_submit, false),
         v.question_snapshot
  into v_show_explanation, v_snapshot
  from public.exam_packages p
  left join public.exam_package_versions v on v.id = v_attempt.package_version_id
  where p.id = v_attempt.package_id;

  if v_show_explanation or v_is_admin then
    with pkg_questions as (
      select snap.question_id, snap.position
      from jsonb_to_recordset(v_snapshot) as snap(question_id uuid, position integer)
      where v_snapshot is not null and jsonb_array_length(v_snapshot) > 0
      union all
      select pq.question_id, pq.position
      from public.exam_package_questions pq
      where (v_snapshot is null or jsonb_array_length(v_snapshot) = 0)
        and pq.package_id = v_attempt.package_id
    )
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
    from pkg_questions pq
    join public.questions q on q.id = pq.question_id
    join public.subjects s on s.id = q.subject_id
    left join public.exam_answers a on a.attempt_id = p_attempt_id and a.question_id = q.id
    left join public.question_answer_keys k on k.question_id = q.id;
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

revoke all on function public.get_exam_result(uuid) from public, anon;
grant execute on function public.get_exam_result(uuid) to authenticated;
