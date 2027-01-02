-- Image-based question support for transactional CSV import.
-- Preserves all existing 91 rows, Strict Mode, draft default, and duplicate detection.
create or replace function public.import_question_bank_batch(
  p_actor_user_id uuid,
  p_rows jsonb,
  p_dry_run boolean,
  p_rejected_count integer default 0,
  p_pre_duplicate_count integer default 0
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_duplicates jsonb := '[]'::jsonb;
  v_inserted jsonb := '[]'::jsonb;
  v_duplicate_count integer := 0;
  v_candidate_count integer := 0;
  v_imported_count integer := 0;
  v_imported_ids jsonb := '[]'::jsonb;
begin
  if p_actor_user_id is null or not exists (
    select 1 from public.user_roles r where r.user_id = p_actor_user_id and r.role = 'admin'
  ) then
    raise exception 'admin required';
  end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'rows must be an array'; end if;

  with incoming as (
    select value as row_value, ordinality as row_index
    from jsonb_array_elements(p_rows) with ordinality
  ), marked as (
    select i.row_index,
      case
        when exists (
          select 1 from public.questions q
          where lower(q.source_file) = lower(i.row_value->>'source_file')
            and lower(q.source_number) = lower(i.row_value->>'source_number')
        ) then 'source_file + nomor'
        when btrim(coalesce(i.row_value->>'question_text', '')) <> '' and exists (
          select 1 from public.questions q
          where btrim(coalesce(q.question_text, '')) <> ''
            and regexp_replace(lower(btrim(q.question_text)), '[[:space:]]+', ' ', 'g') =
                regexp_replace(lower(btrim(i.row_value->>'question_text')), '[[:space:]]+', ' ', 'g')
        ) then 'teks soal sudah ada'
        when exists (
          select 1 from jsonb_array_elements(p_rows) with ordinality previous(value, ordinality)
          where previous.ordinality < i.row_index and (
            (lower(previous.value->>'source_file') = lower(i.row_value->>'source_file')
              and lower(previous.value->>'source_number') = lower(i.row_value->>'source_number'))
            or (
              btrim(coalesce(i.row_value->>'question_text', '')) <> ''
              and regexp_replace(lower(btrim(previous.value->>'question_text')), '[[:space:]]+', ' ', 'g') =
                  regexp_replace(lower(btrim(i.row_value->>'question_text')), '[[:space:]]+', ' ', 'g')
            )
          )
        ) then 'duplikat dalam CSV'
      end as reason
    from incoming i
  )
  select coalesce(jsonb_agg(jsonb_build_object('index', row_index, 'reason', reason) order by row_index)
    filter (where reason is not null), '[]'::jsonb)
  into v_duplicates from marked;

  v_duplicate_count := jsonb_array_length(v_duplicates);
  v_candidate_count := jsonb_array_length(p_rows) - v_duplicate_count;
  if p_dry_run then
    return jsonb_build_object(
      'dryRun', true,
      'validCount', v_candidate_count,
      'rejectedCount', p_rejected_count,
      'duplicateCount', v_duplicate_count,
      'duplicates', v_duplicates,
      'importedIds', '[]'::jsonb
    );
  end if;

  with incoming as (
    select value as row_value, ordinality as row_index
    from jsonb_array_elements(p_rows) with ordinality
  ), inserted as (
    insert into public.questions (
      subject_id, question_text, question_image_path, points, status,
      source_file, source_number, review_status, review_note
    )
    select
      (i.row_value->>'subject_id')::uuid,
      coalesce(i.row_value->>'question_text', ''),
      nullif(i.row_value->>'question_image_path', ''),
      coalesce((i.row_value->>'question_points')::numeric, 1),
      'draft',
      i.row_value->>'source_file',
      i.row_value->>'source_number',
      coalesce(i.row_value->>'review_status', 'BELUM DIVERIFIKASI'),
      nullif(i.row_value->>'review_note', '')
    from incoming i
    where not exists (
      select 1 from jsonb_array_elements(v_duplicates) d
      where (d->>'index')::bigint = i.row_index
    )
    on conflict do nothing
    returning id, source_file, source_number
  )
  select coalesce(jsonb_agg(to_jsonb(inserted)), '[]'::jsonb) into v_inserted from inserted;

  insert into public.question_options (question_id, option_label, option_text, option_weight)
  select new_question.id,
    option_row.option_value->>'option_label',
    coalesce(option_row.option_value->>'option_text', ''),
    nullif(option_row.option_value->>'option_weight', '')::numeric
  from jsonb_to_recordset(v_inserted) as new_question(id uuid, source_file text, source_number text)
  join jsonb_array_elements(p_rows) as source_row(value)
    on lower(source_row.value->>'source_file') = lower(new_question.source_file)
   and lower(source_row.value->>'source_number') = lower(new_question.source_number)
  cross join lateral jsonb_array_elements(source_row.value->'options') as option_row(option_value);

  insert into public.question_answer_keys (question_id, correct_option_id, explanation)
  select new_question.id,
    option_row.id,
    nullif(source_row.value->>'explanation', '')
  from jsonb_to_recordset(v_inserted) as new_question(id uuid, source_file text, source_number text)
  join jsonb_array_elements(p_rows) as source_row(value)
    on lower(source_row.value->>'source_file') = lower(new_question.source_file)
   and lower(source_row.value->>'source_number') = lower(new_question.source_number)
  left join public.question_options option_row
    on option_row.question_id = new_question.id
   and option_row.option_label = nullif(source_row.value->>'correct_option_label', '')
  where nullif(source_row.value->>'correct_option_label', '') is not null
     or nullif(source_row.value->>'explanation', '') is not null;

  select count(*)::integer, coalesce(jsonb_agg(to_jsonb(id)), '[]'::jsonb)
  into v_imported_count, v_imported_ids
  from jsonb_to_recordset(v_inserted) as inserted_question(id uuid);

  insert into public.admin_audit_logs (actor_user_id, action, entity_type, metadata)
  values (p_actor_user_id, 'question.csv_import', 'questions', jsonb_build_object(
    'imported_count', v_imported_count,
    'duplicate_count', v_duplicate_count + p_pre_duplicate_count + greatest(v_candidate_count - v_imported_count, 0),
    'rejected_count', p_rejected_count
  ));

  return jsonb_build_object(
    'dryRun', false,
    'validCount', v_imported_count,
    'rejectedCount', p_rejected_count,
    'duplicateCount', v_duplicate_count + greatest(v_candidate_count - v_imported_count, 0),
    'duplicates', v_duplicates,
    'importedIds', v_imported_ids
  );
end;
$$;

revoke all on function public.import_question_bank_batch(uuid, jsonb, boolean, integer, integer) from public, anon, authenticated;
grant execute on function public.import_question_bank_batch(uuid, jsonb, boolean, integer, integer) to service_role;
