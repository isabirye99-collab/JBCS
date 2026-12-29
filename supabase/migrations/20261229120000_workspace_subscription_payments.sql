-- Clinic subscription payment ledger and audited activation workflow.
-- This migration is intentionally committed for review; it is not applied to the live database here.

create table if not exists public.workspace_subscription_payments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.business_workspaces(id) on delete restrict,
  subscription_id uuid references public.workspace_subscriptions(id) on delete set null,
  amount numeric(14,2) not null check (amount > 0),
  currency character(3) not null check (currency in ('UGX', 'USD')),
  billing_interval text not null default 'annual' check (billing_interval = 'annual'),
  payment_method text not null check (payment_method in ('mobile_money', 'bank_transfer', 'card', 'cash', 'other')),
  transaction_reference text not null check (length(trim(transaction_reference)) > 0),
  payment_date date not null default current_date,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  confirmed_by uuid references auth.users(id) on delete set null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workspace_subscription_payments_confirmation_check
    check ((status = 'confirmed' and confirmed_at is not null and confirmed_by is not null) or status <> 'confirmed')
);

create unique index if not exists workspace_subscription_payments_reference_unique
  on public.workspace_subscription_payments (lower(trim(transaction_reference)));

create index if not exists workspace_subscription_payments_workspace_created_idx
  on public.workspace_subscription_payments (workspace_id, created_at desc);

alter table public.workspace_subscription_payments enable row level security;
revoke all on public.workspace_subscription_payments from anon, authenticated;
grant all on public.workspace_subscription_payments to service_role;

create or replace function public.confirm_workspace_subscription_payment(
  p_payment_id uuid,
  p_confirmed_by uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_payment public.workspace_subscription_payments%rowtype;
  v_workspace public.business_workspaces%rowtype;
  v_subscription public.workspace_subscriptions%rowtype;
  v_now timestamptz := now();
begin
  if p_confirmed_by is null then
    raise exception 'A confirming administrator is required';
  end if;

  select * into v_payment
  from public.workspace_subscription_payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Payment record not found';
  end if;

  if v_payment.status <> 'pending' then
    raise exception 'Only pending payments can be confirmed';
  end if;

  select * into v_workspace
  from public.business_workspaces
  where id = v_payment.workspace_id
    and workspace_type = 'medical_center'
    and is_active = true
  for update;

  if not found then
    raise exception 'Active clinic workspace not found';
  end if;

  update public.workspace_subscription_payments
  set status = 'confirmed',
      confirmed_by = p_confirmed_by,
      confirmed_at = v_now,
      updated_at = v_now
  where id = p_payment_id
  returning * into v_payment;

  insert into public.workspace_subscriptions (
    workspace_id, billing_interval, billing_currency, status,
    trial_started_at, trial_ends_at,
    current_period_starts_at, current_period_ends_at,
    provider, updated_at
  )
  values (
    v_workspace.id, 'annual', v_payment.currency, 'active',
    v_now, v_now + interval '14 days',
    v_now, v_now + interval '1 year',
    'manual', v_now
  )
  on conflict (workspace_id) do update
  set billing_interval = 'annual',
      billing_currency = excluded.billing_currency,
      status = 'active',
      current_period_starts_at = case
        when workspace_subscriptions.status = 'active'
          and workspace_subscriptions.current_period_ends_at > v_now
        then coalesce(workspace_subscriptions.current_period_starts_at, v_now)
        else v_now
      end,
      current_period_ends_at = case
        when workspace_subscriptions.status = 'active'
          and workspace_subscriptions.current_period_ends_at > v_now
        then workspace_subscriptions.current_period_ends_at + interval '1 year'
        else v_now + interval '1 year'
      end,
      provider = 'manual',
      updated_at = v_now
  returning * into v_subscription;

  update public.workspace_subscription_payments
  set subscription_id = v_subscription.id,
      updated_at = v_now
  where id = p_payment_id
  returning * into v_payment;

  return jsonb_build_object(
    'payment', to_jsonb(v_payment),
    'subscription', to_jsonb(v_subscription),
    'workspace', jsonb_build_object('id', v_workspace.id, 'slug', v_workspace.slug, 'name', v_workspace.name)
  );
end;
$$;

revoke all on function public.confirm_workspace_subscription_payment(uuid, uuid) from public, anon, authenticated;
grant execute on function public.confirm_workspace_subscription_payment(uuid, uuid) to service_role;
