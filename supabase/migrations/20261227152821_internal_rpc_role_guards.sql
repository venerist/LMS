-- Keep authenticated RPC calls available for the Next.js session client, but
-- require an active internal role inside each SECURITY DEFINER function.
-- This prevents a user whose role was revoked from continuing an old attempt
-- through direct PostgREST RPC calls.
do $migration$
declare
  v_function record;
  v_definition text;
  v_guard constant text := 'if v_uid is null then raise exception ''unauthorized''; end if;';
  v_internal_check constant text := E'if v_uid is null then raise exception ''unauthorized''; end if;\n\n  if not exists (\n    select 1 from public.user_roles\n    where user_id = v_uid and role in (''admin'', ''student'')\n  ) then\n    raise exception ''internal access required'';\n  end if;';
begin
  for v_function in
    select p.oid, p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('get_attempt_questions', 'save_exam_answer', 'submit_exam_attempt', 'get_exam_result')
  loop
    v_definition := pg_get_functiondef(v_function.oid);
    if position(v_guard in v_definition) = 0 then
      raise exception 'Expected auth guard not found in public.%', v_function.proname;
    end if;

    v_definition := replace(v_definition, v_guard, v_internal_check);
    execute v_definition;
  end loop;
end;
$migration$;
