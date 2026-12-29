-- Permanently remove the verified-empty commercial schema from the private internal LMS.
-- This does not touch users, content, exam packages, attempts, answers, or results.
drop function public.process_midtrans_payment_event(text, text, text, public.payment_status, text, jsonb);

drop table public.payment_webhook_events;
drop table public.payments;
drop table public.product_packages;
drop table public.products;
drop table public.subscriptions;
drop table public.package_entitlements;

drop type public.payment_status;
drop type public.entitlement_status;
