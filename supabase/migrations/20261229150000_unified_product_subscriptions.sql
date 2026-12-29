-- Shared subscription and payment ledger for every registered Johden application.
-- Additive only: leaves Finance operational tables and the existing clinic ledger untouched.
create table if not exists public.product_subscriptions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.jbcs_applications(id) on delete restrict,
  customer_name text not null check (length(trim(customer_name)) between 2 and 200),
  customer_email text,
  customer_phone text,
  billing_interval text not null default 'annual' check (billing_interval in ('monthly','annual')),
  billing_currency char(3) not null default 'UGX' check (billing_currency in ('UGX','USD')),
  status text not null default 'pending' check (status in ('pending','active','past_due','expired','cancelled')),
  current_period_starts_at timestamptz,
  current_period_ends_at timestamptz,
  notes text,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists product_subscriptions_application_status_idx
  on public.product_subscriptions(application_id, status);
create index if not exists product_subscriptions_customer_email_idx
  on public.product_subscriptions(lower(customer_email)) where customer_email is not null;

create table if not exists public.product_subscription_payments (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.product_subscriptions(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  currency char(3) not null check (currency in ('UGX','USD')),
  billing_interval text not null check (billing_interval in ('monthly','annual')),
  payment_method text not null check (payment_method in ('mobile_money','bank_transfer','card','cash','other')),
  transaction_reference text not null check (length(trim(transaction_reference)) between 3 and 120),
  payment_date date not null,
  status text not null default 'pending' check (status in ('pending','confirmed','rejected')),
  notes text,
  created_by uuid,
  confirmed_by uuid,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists product_subscription_payments_reference_unique
  on public.product_subscription_payments(lower(trim(transaction_reference)));
create index if not exists product_subscription_payments_subscription_idx
  on public.product_subscription_payments(subscription_id, created_at desc);

alter table public.product_subscriptions enable row level security;
alter table public.product_subscription_payments enable row level security;
revoke all on public.product_subscriptions from anon, authenticated;
revoke all on public.product_subscription_payments from anon, authenticated;
grant all on public.product_subscriptions to service_role;
grant all on public.product_subscription_payments to service_role;

create or replace function public.confirm_product_subscription_payment(
  p_payment_id uuid,
  p_confirmed_by uuid
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_payment public.product_subscription_payments%rowtype;
  v_subscription public.product_subscriptions%rowtype;
  v_now timestamptz := now();
  v_period_start timestamptz;
  v_period_end timestamptz;
begin
  select * into v_payment
  from public.product_subscription_payments
  where id = p_payment_id
  for update;
  if not found then raise exception 'Payment not found.' using errcode = 'P0002'; end if;
  if v_payment.status <> 'pending' then
    raise exception 'Only pending payments can be confirmed.' using errcode = '23514';
  end if;

  select * into v_subscription
  from public.product_subscriptions
  where id = v_payment.subscription_id
  for update;
  if not found then raise exception 'Subscription not found.' using errcode = 'P0002'; end if;

  if v_subscription.status = 'active'
     and v_subscription.current_period_ends_at > v_now then
    v_period_start := coalesce(v_subscription.current_period_starts_at, v_now);
    v_period_end := v_subscription.current_period_ends_at
      + case when v_payment.billing_interval = 'monthly' then interval '1 month' else interval '1 year' end;
  else
    v_period_start := v_now;
    v_period_end := v_now
      + case when v_payment.billing_interval = 'monthly' then interval '1 month' else interval '1 year' end;
  end if;

  update public.product_subscription_payments
  set status = 'confirmed', confirmed_by = p_confirmed_by,
      confirmed_at = v_now, updated_at = v_now
  where id = p_payment_id returning * into v_payment;

  update public.product_subscriptions
  set status = 'active', billing_interval = v_payment.billing_interval,
      billing_currency = v_payment.currency,
      current_period_starts_at = v_period_start,
      current_period_ends_at = v_period_end,
      updated_by = p_confirmed_by, updated_at = v_now
  where id = v_subscription.id returning * into v_subscription;

  return jsonb_build_object('payment',to_jsonb(v_payment),'subscription',to_jsonb(v_subscription));
end;
$$;
revoke all on function public.confirm_product_subscription_payment(uuid, uuid) from public, anon, authenticated;
grant execute on function public.confirm_product_subscription_payment(uuid, uuid) to service_role;
