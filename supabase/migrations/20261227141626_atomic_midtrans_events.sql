-- Process verified Midtrans notifications, payment transitions, and entitlements atomically.
create or replace function public.process_midtrans_payment_event(
  p_order_id text,
  p_event_key text,
  p_transaction_status text,
  p_next_status public.payment_status,
  p_transaction_id text,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
  v_event_id uuid;
  v_transition_allowed boolean := false;
  v_package record;
  v_alternate record;
begin
  select * into v_payment from public.payments
  where order_id = p_order_id for update;
  if not found then raise exception 'order not found'; end if;

  insert into public.payment_webhook_events(provider, event_key, order_id, transaction_status, payload)
  values ('midtrans', p_event_key, p_order_id, p_transaction_status, p_payload)
  on conflict (event_key) do nothing
  returning id into v_event_id;
  if v_event_id is null then
    return jsonb_build_object('handled', true, 'duplicate', true);
  end if;

  v_transition_allowed :=
    v_payment.status = p_next_status
    or v_payment.status = 'pending'
    or (v_payment.status in ('failed', 'expired') and p_next_status = 'paid')
    or (v_payment.status = 'paid' and p_next_status in ('refunded', 'chargeback'));
  if not v_transition_allowed then
    return jsonb_build_object('handled', true, 'duplicate', false, 'ignored', true, 'status', v_payment.status);
  end if;

  if v_payment.status <> p_next_status then
    update public.payments set
      status = p_next_status,
      provider_transaction_id = coalesce(p_transaction_id, provider_transaction_id),
      paid_at = case when p_next_status = 'paid' then coalesce(paid_at, now()) else paid_at end
    where id = v_payment.id;

    if p_next_status = 'paid' then
      insert into public.package_entitlements(user_id, package_id, granted_by, expires_at)
      select v_payment.user_id, pp.package_id, 'payment:' || v_payment.order_id,
        case when pr.access_duration_days is null then null
          else now() + make_interval(days => pr.access_duration_days) end
      from public.product_packages pp
      join public.products pr on pr.id = pp.product_id
      where pp.product_id = v_payment.product_id
      on conflict (user_id, package_id) do update
        set granted_by = excluded.granted_by, expires_at = excluded.expires_at;
    elsif p_next_status in ('refunded', 'chargeback') then
      for v_package in
        select e.package_id from public.package_entitlements e
        where e.user_id = v_payment.user_id and e.granted_by = 'payment:' || v_payment.order_id
      loop
        select p.order_id, p.paid_at, pr.access_duration_days
        into v_alternate
        from public.payments p
        join public.product_packages pp on pp.product_id = p.product_id and pp.package_id = v_package.package_id
        join public.products pr on pr.id = p.product_id
        where p.user_id = v_payment.user_id and p.status = 'paid' and p.id <> v_payment.id
        order by p.paid_at desc nulls last
        limit 1;
        if found then
          update public.package_entitlements set
            granted_by = 'payment:' || v_alternate.order_id,
            expires_at = case when v_alternate.access_duration_days is null then null
              else v_alternate.paid_at + make_interval(days => v_alternate.access_duration_days) end
          where user_id = v_payment.user_id and package_id = v_package.package_id
            and granted_by = 'payment:' || v_payment.order_id;
        else
          delete from public.package_entitlements
          where user_id = v_payment.user_id and package_id = v_package.package_id
            and granted_by = 'payment:' || v_payment.order_id;
        end if;
      end loop;
    end if;
  end if;

  return jsonb_build_object('handled', true, 'duplicate', false, 'status', p_next_status);
end;
$$;

revoke all on function public.process_midtrans_payment_event(text, text, text, public.payment_status, text, jsonb) from public, anon, authenticated;
grant execute on function public.process_midtrans_payment_event(text, text, text, public.payment_status, text, jsonb) to service_role;
