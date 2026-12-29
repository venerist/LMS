-- Internal LMS transition: all authenticated users may start published packages.
-- Legacy commercial tables are intentionally retained (and currently empty) to preserve schema history.
create or replace function public.can_access_package(p_package_id uuid, p_user_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select p_user_id = auth.uid() and exists (
    select 1 from public.exam_packages p
    where p.id = p_package_id and p.status = 'published'
  );
$$;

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
  if not public.can_access_package(p_package_id, v_uid) then raise exception 'package unavailable'; end if;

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

revoke all on function public.start_exam_attempt(uuid) from public, anon;
grant execute on function public.start_exam_attempt(uuid) to authenticated;
revoke all on function public.can_access_package(uuid, uuid) from public, anon, authenticated;

-- Disable all application-level commercial writes without dropping historical tables.
revoke all on function public.process_midtrans_payment_event(text, text, text, public.payment_status, text, jsonb)
  from public, anon, authenticated, service_role;
revoke all on public.products, public.product_packages, public.payments, public.payment_webhook_events,
  public.subscriptions, public.package_entitlements from anon, authenticated, service_role;
