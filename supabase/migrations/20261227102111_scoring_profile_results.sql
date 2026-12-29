-- Phase 4: make versioned scoring profiles authoritative and expose configured result review.
insert into public.scoring_profiles (name, version, rules, is_active)
values (
  'Blueprint baseline', 1,
  '{"GENERAL":{"method":"binary","correct_points":5,"incorrect_points":0,"unanswered_points":0},"LOGIC":{"method":"binary","correct_points":5,"incorrect_points":0,"unanswered_points":0},"PRACTICAL":{"method":"option_weight","incorrect_points":0,"unanswered_points":0}}'::jsonb,
  true
)
on conflict (name, version) do update set rules = excluded.rules, is_active = true;

update public.exam_packages p
set scoring_profile_id = sp.id
from public.scoring_profiles sp
where sp.name = 'Blueprint baseline' and sp.version = 1
  and p.scoring_profile_id is null;

update public.exam_package_versions v
set scoring_profile_id = p.scoring_profile_id
from public.exam_packages p
where p.id = v.package_id and v.scoring_profile_id is null;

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
  v_profile_id uuid;
  v_rules jsonb := '{"GENERAL":{"method":"binary","correct_points":5,"incorrect_points":0,"unanswered_points":0},"LOGIC":{"method":"binary","correct_points":5,"incorrect_points":0,"unanswered_points":0},"PRACTICAL":{"method":"option_weight","incorrect_points":0,"unanswered_points":0}}'::jsonb;
  v_total numeric(10,2) := 0;
  v_correct integer := 0;
  v_answered integer := 0;
  v_breakdown jsonb := '{}'::jsonb;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;
  select * into v_attempt from public.exam_attempts
  where id = p_attempt_id and user_id = v_uid for update;
  if not found then raise exception 'attempt unavailable'; end if;
  if v_attempt.status in ('submitted', 'expired') then
    return (select jsonb_build_object('attempt_id', r.attempt_id, 'total_score', r.total_score,
      'correct_count', r.correct_count, 'answered_count', r.answered_count,
      'subject_breakdown', r.subject_breakdown, 'status', v_attempt.status)
      from public.exam_results r where r.attempt_id = p_attempt_id);
  end if;
  if now() < v_attempt.expires_at then
    update public.exam_attempts set status = 'submitted', submitted_at = now() where id = p_attempt_id;
    v_attempt.status := 'submitted';
  else
    update public.exam_attempts set status = 'expired', submitted_at = now() where id = p_attempt_id;
    v_attempt.status := 'expired';
  end if;
  select coalesce(v.scoring_profile_id, p.scoring_profile_id), v.question_snapshot
  into v_profile_id, v_snapshot
  from public.exam_packages p left join public.exam_package_versions v on v.id = v_attempt.package_version_id
  where p.id = v_attempt.package_id;
  select sp.rules into v_rules from public.scoring_profiles sp where sp.id = v_profile_id and sp.is_active;
  v_rules := coalesce(v_rules, '{"GENERAL":{"method":"binary","correct_points":5,"incorrect_points":0,"unanswered_points":0},"LOGIC":{"method":"binary","correct_points":5,"incorrect_points":0,"unanswered_points":0},"PRACTICAL":{"method":"option_weight","incorrect_points":0,"unanswered_points":0}}'::jsonb);

  with pkg_questions as (
    select snap.question_id from jsonb_to_recordset(coalesce(v_snapshot, '[]'::jsonb)) as snap(question_id uuid, position integer)
    where jsonb_array_length(coalesce(v_snapshot, '[]'::jsonb)) > 0
    union all
    select pq.question_id from public.exam_package_questions pq
    where jsonb_array_length(coalesce(v_snapshot, '[]'::jsonb)) = 0 and pq.package_id = v_attempt.package_id
  ), per_question as (
    select s.code as subject_code, a.selected_option_id, k.correct_option_id,
      case
        when a.selected_option_id is null then coalesce((v_rules -> s.code ->> 'unanswered_points')::numeric, 0)
        when v_rules -> s.code ->> 'method' = 'option_weight' then coalesce(o.option_weight, 0)::numeric
        when a.selected_option_id = k.correct_option_id then coalesce((v_rules -> s.code ->> 'correct_points')::numeric, q.points, 5)
        else coalesce((v_rules -> s.code ->> 'incorrect_points')::numeric, 0)
      end as earned_score,
      (a.selected_option_id is not null and a.selected_option_id = k.correct_option_id) as is_correct
    from pkg_questions pq join public.questions q on q.id = pq.question_id
    join public.subjects s on s.id = q.subject_id
    left join public.exam_answers a on a.attempt_id = p_attempt_id and a.question_id = q.id
    left join public.question_answer_keys k on k.question_id = q.id
    left join public.question_options o on o.id = a.selected_option_id and o.question_id = q.id
  ), per_subject as (
    select subject_code, coalesce(sum(earned_score), 0)::numeric(10,2) as score,
      count(*) filter (where is_correct) as correct_count,
      count(*) filter (where selected_option_id is not null) as answered_count, count(*) as total_questions
    from per_question group by subject_code
  )
  select coalesce(sum(score), 0), coalesce(sum(correct_count), 0), coalesce(sum(answered_count), 0),
    coalesce(jsonb_object_agg(subject_code, jsonb_build_object('score', score, 'correct_count', correct_count,
      'answered_count', answered_count, 'total_questions', total_questions)), '{}'::jsonb)
  into v_total, v_correct, v_answered, v_breakdown from per_subject;

  insert into public.exam_results(attempt_id, user_id, scoring_profile_id, total_score, correct_count, answered_count, subject_breakdown)
  values (p_attempt_id, v_uid, v_profile_id, v_total, v_correct, v_answered, v_breakdown)
  on conflict (attempt_id) do nothing;
  return jsonb_build_object('attempt_id', p_attempt_id, 'total_score', v_total, 'correct_count', v_correct,
    'answered_count', v_answered, 'subject_breakdown', v_breakdown, 'status', v_attempt.status);
end;
$$;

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
  v_show boolean := false;
  v_review jsonb := '[]'::jsonb;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;
  select * into v_attempt from public.exam_attempts where id = p_attempt_id;
  if not found or (v_attempt.user_id <> v_uid and not v_is_admin) then raise exception 'result unavailable'; end if;
  if v_attempt.status = 'in_progress' then raise exception 'attempt not finalized'; end if;
  select * into v_result from public.exam_results where attempt_id = p_attempt_id;
  if not found then raise exception 'result unavailable'; end if;
  select coalesce(v.show_explanation_after_submit, p.show_explanation_after_submit, false), v.question_snapshot
  into v_show, v_snapshot from public.exam_packages p
  left join public.exam_package_versions v on v.id = v_attempt.package_version_id where p.id = v_attempt.package_id;
  if v_show or v_is_admin then
    with pkg_questions as (
      select snap.question_id, snap.position from jsonb_to_recordset(coalesce(v_snapshot, '[]'::jsonb)) as snap(question_id uuid, position integer)
      where jsonb_array_length(coalesce(v_snapshot, '[]'::jsonb)) > 0
      union all
      select pq.question_id, pq.position from public.exam_package_questions pq
      where jsonb_array_length(coalesce(v_snapshot, '[]'::jsonb)) = 0 and pq.package_id = v_attempt.package_id
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'question_id', q.id, 'question_text', q.question_text, 'subject', s.code, 'position', pq.position,
      'selected_option_id', a.selected_option_id, 'correct_option_id', k.correct_option_id,
      'is_correct', (a.selected_option_id is not null and a.selected_option_id = k.correct_option_id),
      'explanation', k.explanation,
      'options', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'label', o.option_label, 'text', o.option_text,
        'is_correct', (o.id = k.correct_option_id), 'selected', (o.id = a.selected_option_id), 'weight', o.option_weight) order by o.option_label), '[]'::jsonb)
        from public.question_options o where o.question_id = q.id)
    ) order by pq.position), '[]'::jsonb) into v_review
    from pkg_questions pq join public.questions q on q.id = pq.question_id
    join public.subjects s on s.id = q.subject_id
    left join public.exam_answers a on a.attempt_id = p_attempt_id and a.question_id = q.id
    left join public.question_answer_keys k on k.question_id = q.id;
  end if;
  return jsonb_build_object('attempt_id', v_result.attempt_id, 'package_id', v_attempt.package_id,
    'status', v_attempt.status, 'total_score', v_result.total_score, 'correct_count', v_result.correct_count,
    'answered_count', v_result.answered_count, 'subject_breakdown', v_result.subject_breakdown,
    'calculated_at', v_result.calculated_at, 'show_explanation', (v_show or v_is_admin), 'review', v_review);
end;
$$;

revoke all on function public.submit_exam_attempt(uuid) from public, anon;
grant execute on function public.submit_exam_attempt(uuid) to authenticated;
revoke all on function public.get_exam_result(uuid) from public, anon;
grant execute on function public.get_exam_result(uuid) to authenticated;
