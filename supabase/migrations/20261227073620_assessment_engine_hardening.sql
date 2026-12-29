-- Phase 4 — Assessment Engine hardening
-- Safe to run after 20261227073613_package_versioning.sql.

-- 1. Update start_exam_attempt to record current_version_id for attempt consistency.
create or replace function public.start_exam_attempt(p_package_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.exam_attempts;
  v_duration integer;
  v_version_id uuid;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;
  if not public.can_access_package(p_package_id, v_uid) then
    raise exception 'package unavailable';
  end if;

  select duration_seconds, current_version_id
  into v_duration, v_version_id
  from public.exam_packages
  where id = p_package_id and status = 'published';

  if v_duration is null then raise exception 'package unavailable'; end if;

  insert into public.exam_attempts(user_id, package_id, package_version_id, expires_at)
  values (v_uid, p_package_id, v_version_id, now() + make_interval(secs => v_duration))
  returning * into v_attempt;

  return jsonb_build_object(
    'id', v_attempt.id,
    'package_id', v_attempt.package_id,
    'package_version_id', v_attempt.package_version_id,
    'started_at', v_attempt.started_at,
    'expires_at', v_attempt.expires_at,
    'status', v_attempt.status,
    'server_time', now()
  );
end;
$$;

-- 2. Update get_attempt_questions to return server_time and saved_option_id for resume after refresh.
--    Answer keys and explanations remain strictly excluded before submission.
create or replace function public.get_attempt_questions(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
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

grant execute on function public.start_exam_attempt(uuid) to authenticated;
grant execute on function public.get_attempt_questions(uuid) to authenticated;
