-- Johden Rentals foundation. Isolated from all existing Finance tables.
-- Review-only migration: do not apply to production without explicit approval.

create extension if not exists pgcrypto;

create table if not exists public.rentals_organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  base_currency char(3) not null default 'UGX' check (base_currency = upper(base_currency)),
  status text not null default 'active' check (status in ('active','suspended','archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rentals_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.rentals_organizations(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','property_manager','accountant','staff','viewer')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table if not exists public.rentals_properties (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.rentals_organizations(id) on delete restrict,
  name text not null,
  property_type text not null check (property_type in ('residential','commercial','mixed_use')),
  address text,
  city text,
  country text not null default 'Uganda',
  ownership_mode text not null default 'owned' check (ownership_mode in ('owned','managed_for_owner')),
  notes text,
  status text not null default 'active' check (status in ('active','inactive','archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

create table if not exists public.rentals_owners (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.rentals_organizations(id) on delete restrict,
  full_name text not null,
  phone text,
  email text,
  address text,
  payment_details jsonb not null default '{}'::jsonb,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

create table if not exists public.rentals_property_owners (
  organization_id uuid not null,
  property_id uuid not null,
  owner_id uuid not null,
  ownership_share numeric(5,2) not null default 100 check (ownership_share > 0 and ownership_share <= 100),
  created_at timestamptz not null default now(),
  primary key (property_id, owner_id),
  foreign key (organization_id, property_id) references public.rentals_properties(organization_id, id) on delete restrict,
  foreign key (organization_id, owner_id) references public.rentals_owners(organization_id, id) on delete restrict
);

create table if not exists public.rentals_units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.rentals_organizations(id) on delete restrict,
  property_id uuid not null,
  unit_code text not null,
  unit_type text,
  bedrooms integer check (bedrooms is null or bedrooms >= 0),
  bathrooms numeric(3,1) check (bathrooms is null or bathrooms >= 0),
  default_rent numeric(18,2) not null default 0 check (default_rent >= 0),
  status text not null default 'vacant' check (status in ('vacant','occupied','maintenance','inactive')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (property_id, unit_code),
  foreign key (organization_id, property_id) references public.rentals_properties(organization_id, id) on delete restrict
);

create table if not exists public.rentals_tenants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.rentals_organizations(id) on delete restrict,
  full_name text not null,
  phone text,
  email text,
  national_id_reference text,
  emergency_contact jsonb not null default '{}'::jsonb,
  notes text,
  status text not null default 'active' check (status in ('active','inactive','blacklisted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

create table if not exists public.rentals_leases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.rentals_organizations(id) on delete restrict,
  property_id uuid not null,
  unit_id uuid not null,
  tenant_id uuid not null,
  agreement_reference text,
  start_date date not null,
  end_date date,
  rent_amount numeric(18,2) not null check (rent_amount >= 0),
  currency char(3) not null default 'UGX',
  billing_frequency text not null check (billing_frequency in ('monthly','quarterly','six_monthly','annual')),
  first_due_date date not null,
  billing_paused_at timestamptz,
  billing_paused_by uuid references auth.users(id) on delete set null,
  billing_pause_reason text,
  status text not null default 'active' check (status in ('draft','active','ended','terminated')),
  terms_snapshot jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, property_id) references public.rentals_properties(organization_id, id) on delete restrict,
  foreign key (organization_id, unit_id) references public.rentals_units(organization_id, id) on delete restrict,
  foreign key (organization_id, tenant_id) references public.rentals_tenants(organization_id, id) on delete restrict,
  check (end_date is null or end_date >= start_date),
  check ((billing_paused_at is null and billing_pause_reason is null) or (billing_paused_at is not null and length(trim(coalesce(billing_pause_reason,''))) > 0))
);

create table if not exists public.rentals_charges (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.rentals_organizations(id) on delete restrict,
  lease_id uuid not null,
  charge_type text not null default 'rent' check (charge_type in ('rent','late_fee','utility','other')),
  period_start date not null,
  period_end date not null,
  due_date date not null,
  description text not null,
  amount numeric(18,2) not null check (amount > 0),
  amount_paid numeric(18,2) not null default 0 check (amount_paid >= 0 and amount_paid <= amount),
  status text not null default 'open' check (status in ('open','partially_paid','paid','void')),
  generated_by text not null default 'manual' check (generated_by in ('manual','scheduled')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (lease_id, charge_type, period_start, period_end),
  foreign key (organization_id, lease_id) references public.rentals_leases(organization_id, id) on delete restrict,
  check (period_end >= period_start)
);

create table if not exists public.rentals_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.rentals_organizations(id) on delete restrict,
  tenant_id uuid not null,
  lease_id uuid,
  receipt_number text not null,
  payment_date date not null default current_date,
  amount numeric(18,2) not null check (amount > 0),
  currency char(3) not null default 'UGX',
  method text not null check (method in ('cash','bank_transfer','mobile_money','cheque','other')),
  reference text,
  status text not null default 'confirmed' check (status in ('confirmed','reversed')),
  notes text,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, receipt_number),
  foreign key (organization_id, tenant_id) references public.rentals_tenants(organization_id, id) on delete restrict,
  foreign key (organization_id, lease_id) references public.rentals_leases(organization_id, id) on delete restrict
);

create table if not exists public.rentals_payment_allocations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.rentals_organizations(id) on delete restrict,
  payment_id uuid not null,
  charge_id uuid not null,
  amount numeric(18,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  unique (payment_id, charge_id),
  foreign key (organization_id, payment_id) references public.rentals_payments(organization_id, id) on delete restrict,
  foreign key (organization_id, charge_id) references public.rentals_charges(organization_id, id) on delete restrict
);

create table if not exists public.rentals_deposits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.rentals_organizations(id) on delete restrict,
  lease_id uuid not null,
  transaction_type text not null check (transaction_type in ('received','refund','deduction','adjustment')),
  amount numeric(18,2) not null check (amount > 0),
  transaction_date date not null default current_date,
  reference text,
  reason text not null,
  approval_status text not null default 'pending' check (approval_status in ('pending','approved','rejected')),
  requested_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (organization_id, lease_id) references public.rentals_leases(organization_id, id) on delete restrict,
  check (approved_by is null or approved_by <> requested_by),
  check (approval_status <> 'approved' or (approved_by is not null and approved_at is not null))
);

create table if not exists public.rentals_maintenance (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.rentals_organizations(id) on delete restrict,
  property_id uuid not null,
  unit_id uuid,
  title text not null,
  description text,
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','assigned','in_progress','waiting','completed','cancelled')),
  assigned_to uuid references auth.users(id) on delete set null,
  estimated_cost numeric(18,2) check (estimated_cost is null or estimated_cost >= 0),
  actual_cost numeric(18,2) check (actual_cost is null or actual_cost >= 0),
  reported_at timestamptz not null default now(),
  completed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, property_id) references public.rentals_properties(organization_id, id) on delete restrict,
  foreign key (organization_id, unit_id) references public.rentals_units(organization_id, id) on delete restrict
);

create table if not exists public.rentals_audit_log (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.rentals_organizations(id) on delete restrict,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  reason text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists rentals_members_user_active_idx on public.rentals_members(user_id, is_active);
create index if not exists rentals_properties_org_idx on public.rentals_properties(organization_id, status);
create index if not exists rentals_units_property_idx on public.rentals_units(organization_id, property_id, status);
create index if not exists rentals_leases_due_idx on public.rentals_leases(organization_id, status, first_due_date);
create index if not exists rentals_charges_due_idx on public.rentals_charges(organization_id, due_date, status);
create index if not exists rentals_payments_date_idx on public.rentals_payments(organization_id, payment_date desc);
create index if not exists rentals_maintenance_status_idx on public.rentals_maintenance(organization_id, status, priority);

create or replace function public.rentals_is_member(target_organization uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.rentals_members m
    join public.rentals_organizations o on o.id = m.organization_id
    where m.organization_id = target_organization
      and m.user_id = auth.uid()
      and m.is_active = true
      and o.status = 'active'
  );
$$;

create or replace function public.rentals_can_manage(target_organization uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.rentals_members m
    join public.rentals_organizations o on o.id = m.organization_id
    where m.organization_id = target_organization
      and m.user_id = auth.uid()
      and m.is_active = true
      and o.status = 'active'
      and m.role in ('owner','property_manager','accountant')
  );
$$;

revoke all on function public.rentals_is_member(uuid) from public;
revoke all on function public.rentals_can_manage(uuid) from public;
grant execute on function public.rentals_is_member(uuid) to authenticated;
grant execute on function public.rentals_can_manage(uuid) to authenticated;

alter table public.rentals_organizations enable row level security;
alter table public.rentals_members enable row level security;
alter table public.rentals_properties enable row level security;
alter table public.rentals_owners enable row level security;
alter table public.rentals_property_owners enable row level security;
alter table public.rentals_units enable row level security;
alter table public.rentals_tenants enable row level security;
alter table public.rentals_leases enable row level security;
alter table public.rentals_charges enable row level security;
alter table public.rentals_payments enable row level security;
alter table public.rentals_payment_allocations enable row level security;
alter table public.rentals_deposits enable row level security;
alter table public.rentals_maintenance enable row level security;
alter table public.rentals_audit_log enable row level security;

create policy rentals_org_select on public.rentals_organizations for select to authenticated using (public.rentals_is_member(id));
create policy rentals_members_select on public.rentals_members for select to authenticated using (public.rentals_is_member(organization_id));
create policy rentals_members_manage on public.rentals_members for all to authenticated using (public.rentals_can_manage(organization_id)) with check (public.rentals_can_manage(organization_id));

create policy rentals_properties_access on public.rentals_properties for all to authenticated using (public.rentals_is_member(organization_id)) with check (public.rentals_can_manage(organization_id));
create policy rentals_owners_access on public.rentals_owners for all to authenticated using (public.rentals_is_member(organization_id)) with check (public.rentals_can_manage(organization_id));
create policy rentals_property_owners_access on public.rentals_property_owners for all to authenticated using (public.rentals_is_member(organization_id)) with check (public.rentals_can_manage(organization_id));
create policy rentals_units_access on public.rentals_units for all to authenticated using (public.rentals_is_member(organization_id)) with check (public.rentals_can_manage(organization_id));
create policy rentals_tenants_access on public.rentals_tenants for all to authenticated using (public.rentals_is_member(organization_id)) with check (public.rentals_can_manage(organization_id));
create policy rentals_leases_access on public.rentals_leases for all to authenticated using (public.rentals_is_member(organization_id)) with check (public.rentals_can_manage(organization_id));
create policy rentals_charges_access on public.rentals_charges for all to authenticated using (public.rentals_is_member(organization_id)) with check (public.rentals_can_manage(organization_id));
create policy rentals_payments_access on public.rentals_payments for all to authenticated using (public.rentals_is_member(organization_id)) with check (public.rentals_can_manage(organization_id));
create policy rentals_payment_allocations_access on public.rentals_payment_allocations for all to authenticated using (public.rentals_is_member(organization_id)) with check (public.rentals_can_manage(organization_id));
create policy rentals_deposits_access on public.rentals_deposits for all to authenticated using (public.rentals_is_member(organization_id)) with check (public.rentals_can_manage(organization_id));
create policy rentals_maintenance_access on public.rentals_maintenance for all to authenticated using (public.rentals_is_member(organization_id)) with check (public.rentals_can_manage(organization_id));
create policy rentals_audit_select on public.rentals_audit_log for select to authenticated using (public.rentals_is_member(organization_id));
create policy rentals_audit_insert on public.rentals_audit_log for insert to authenticated with check (public.rentals_is_member(organization_id) and actor_id = auth.uid());

grant select on public.rentals_organizations, public.rentals_members to authenticated;
grant select, insert, update on public.rentals_properties, public.rentals_owners, public.rentals_property_owners, public.rentals_units, public.rentals_tenants, public.rentals_leases, public.rentals_charges, public.rentals_payments, public.rentals_payment_allocations, public.rentals_deposits, public.rentals_maintenance to authenticated;
grant select, insert on public.rentals_audit_log to authenticated;

-- Intentionally no DELETE grants: records should be archived, reversed, or corrected with an audit trail.
