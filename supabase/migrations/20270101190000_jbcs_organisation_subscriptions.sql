-- Additive organisation approval and subscription foundation for the JBCS Control Centre.
-- Does not modify Finance tables or existing customer data. Review and apply only after preview validation.

create table if not exists public.jbcs_organisations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete set null,
  name text not null,
  legal_name text,
  contact_name text,
  email text,
  phone text,
  country text not null default 'Uganda',
  address text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','suspended')),
  review_notes text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists jbcs_organisations_status_created_idx
  on public.jbcs_organisations(status, created_at desc);
create index if not exists jbcs_organisations_owner_idx
  on public.jbcs_organisations(owner_user_id);

create table if not exists public.jbcs_organisation_subscriptions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.jbcs_organisations(id) on delete restrict,
  application_id uuid not null references public.jbcs_applications(id) on delete restrict,
  plan_name text not null default 'Standard',
  billing_cycle text not null check (billing_cycle in ('monthly','quarterly','six_monthly','annual')),
  amount numeric(14,2) not null check (amount >= 0),
  currency text not null default 'UGX',
  status text not null default 'pending' check (status in ('pending','active','past_due','cancelled','suspended','expired')),
  starts_at date,
  current_period_end date,
  next_due_date date,
  auto_renew boolean not null default false,
  finance_invoice_id uuid,
  finance_invoice_number text,
  finance_invoice_sync_status text not null default 'not_synced',
  finance_invoice_synced_at timestamptz,
  finance_invoice_sync_error text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, application_id)
);

create index if not exists jbcs_org_subscriptions_due_idx
  on public.jbcs_organisation_subscriptions(status, next_due_date);

create table if not exists public.jbcs_subscription_payments (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.jbcs_organisation_subscriptions(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'UGX',
  method text not null default 'manual' check (method in ('manual','mobile_money','bank_transfer','card','other')),
  reference text,
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  paid_at timestamptz,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists jbcs_subscription_payments_status_idx
  on public.jbcs_subscription_payments(status, created_at desc);

alter table public.jbcs_organisations enable row level security;
alter table public.jbcs_organisation_subscriptions enable row level security;
alter table public.jbcs_subscription_payments enable row level security;

drop policy if exists jbcs_organisations_admin_all on public.jbcs_organisations;
create policy jbcs_organisations_admin_all on public.jbcs_organisations
  for all to authenticated using (public.is_jbcs_platform_admin())
  with check (public.is_jbcs_platform_admin());

drop policy if exists jbcs_org_subscriptions_admin_all on public.jbcs_organisation_subscriptions;
create policy jbcs_org_subscriptions_admin_all on public.jbcs_organisation_subscriptions
  for all to authenticated using (public.is_jbcs_platform_admin())
  with check (public.is_jbcs_platform_admin());

drop policy if exists jbcs_subscription_payments_admin_all on public.jbcs_subscription_payments;
create policy jbcs_subscription_payments_admin_all on public.jbcs_subscription_payments
  for all to authenticated using (public.is_jbcs_platform_admin())
  with check (public.is_jbcs_platform_admin());

revoke all on public.jbcs_organisations, public.jbcs_organisation_subscriptions, public.jbcs_subscription_payments from anon;
grant select, insert, update, delete on public.jbcs_organisations, public.jbcs_organisation_subscriptions, public.jbcs_subscription_payments to authenticated, service_role;


-- Safe additive upgrades for previews where the subscription table already exists.
alter table public.jbcs_organisation_subscriptions
  add column if not exists finance_invoice_id uuid,
  add column if not exists finance_invoice_number text,
  add column if not exists finance_invoice_sync_status text not null default 'not_synced',
  add column if not exists finance_invoice_synced_at timestamptz,
  add column if not exists finance_invoice_sync_error text;
