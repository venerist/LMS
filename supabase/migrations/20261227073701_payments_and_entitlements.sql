-- Phase 6 — Products, Payments, Webhook Events (Midtrans), and Entitlements
-- Safe to run after 20261227073628_versioned_scoring.sql.

create type public.payment_status as enum (
  'pending',
  'paid',
  'failed',
  'expired',
  'refunded',
  'chargeback'
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  amount_idr integer not null check (amount_idr > 0),
  currency text not null default 'IDR' check (currency = 'IDR'),
  access_duration_days integer check (access_duration_days is null or access_duration_days > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.product_packages (
  product_id uuid not null references public.products(id) on delete cascade,
  package_id uuid not null references public.exam_packages(id) on delete cascade,
  primary key (product_id, package_id)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id),
  amount_idr integer not null check (amount_idr > 0),
  currency text not null default 'IDR' check (currency = 'IDR'),
  provider text not null default 'midtrans',
  provider_transaction_id text unique,
  status public.payment_status not null default 'pending',
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'midtrans',
  event_key text not null unique,
  order_id text not null,
  transaction_status text not null,
  payload jsonb not null,
  processed_at timestamptz not null default now()
);

create index if not exists idx_payments_user_created on public.payments(user_id, created_at desc);
create index if not exists idx_payments_status on public.payments(status);
create index if not exists idx_webhook_events_order on public.payment_webhook_events(order_id);

drop trigger if exists trg_payments_updated_at on public.payments;
create trigger trg_payments_updated_at
before update on public.payments
for each row execute procedure public.set_updated_at();

-- RLS
alter table public.products enable row level security;
alter table public.product_packages enable row level security;
alter table public.payments enable row level security;
alter table public.payment_webhook_events enable row level security;

create policy "active products visible" on public.products
  for select to authenticated using (is_active = true or public.is_admin());

create policy "payments read own or admin" on public.payments
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());

create policy "webhook events admin only" on public.payment_webhook_events
  for select to authenticated using (public.is_admin());

-- Strict privileges: writes happen exclusively via trusted server-side payment service.
revoke all on public.products from anon, authenticated;
grant select on public.products to authenticated;

revoke all on public.product_packages from anon, authenticated;

revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;

revoke all on public.payment_webhook_events from anon, authenticated;
grant select on public.payment_webhook_events to authenticated;
