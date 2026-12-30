-- Rentals role-specific write permissions and audit-log protection.
-- This migration only affects rentals_* objects.

create or replace function public.rentals_can_administer(target_organization uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.rentals_members m
    join public.rentals_organizations o on o.id = m.organization_id
    where m.organization_id = target_organization
      and m.user_id = auth.uid()
      and m.is_active = true
      and o.status = 'active'
      and m.role in ('owner','property_manager')
  );
$$;

create or replace function public.rentals_can_manage_finances(target_organization uuid)
returns boolean
language sql stable security definer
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

revoke all on function public.rentals_can_administer(uuid) from public, anon;
revoke all on function public.rentals_can_manage_finances(uuid) from public, anon;
grant execute on function public.rentals_can_administer(uuid) to authenticated;
grant execute on function public.rentals_can_manage_finances(uuid) to authenticated;

-- Property and tenancy setup is limited to owners and property managers.
drop policy if exists rentals_properties_access on public.rentals_properties;
create policy rentals_properties_select on public.rentals_properties
  for select to authenticated using (public.rentals_is_member(organization_id));
create policy rentals_properties_insert on public.rentals_properties
  for insert to authenticated with check (public.rentals_can_administer(organization_id));
create policy rentals_properties_update on public.rentals_properties
  for update to authenticated using (public.rentals_can_administer(organization_id))
  with check (public.rentals_can_administer(organization_id));

drop policy if exists rentals_owners_access on public.rentals_owners;
create policy rentals_owners_select on public.rentals_owners
  for select to authenticated using (public.rentals_is_member(organization_id));
create policy rentals_owners_insert on public.rentals_owners
  for insert to authenticated with check (public.rentals_can_administer(organization_id));
create policy rentals_owners_update on public.rentals_owners
  for update to authenticated using (public.rentals_can_administer(organization_id))
  with check (public.rentals_can_administer(organization_id));

drop policy if exists rentals_property_owners_access on public.rentals_property_owners;
create policy rentals_property_owners_select on public.rentals_property_owners
  for select to authenticated using (public.rentals_is_member(organization_id));
create policy rentals_property_owners_insert on public.rentals_property_owners
  for insert to authenticated with check (public.rentals_can_administer(organization_id));
create policy rentals_property_owners_update on public.rentals_property_owners
  for update to authenticated using (public.rentals_can_administer(organization_id))
  with check (public.rentals_can_administer(organization_id));

drop policy if exists rentals_units_access on public.rentals_units;
create policy rentals_units_select on public.rentals_units
  for select to authenticated using (public.rentals_is_member(organization_id));
create policy rentals_units_insert on public.rentals_units
  for insert to authenticated with check (public.rentals_can_administer(organization_id));
create policy rentals_units_update on public.rentals_units
  for update to authenticated using (public.rentals_can_administer(organization_id))
  with check (public.rentals_can_administer(organization_id));

drop policy if exists rentals_tenants_access on public.rentals_tenants;
create policy rentals_tenants_select on public.rentals_tenants
  for select to authenticated using (public.rentals_is_member(organization_id));
create policy rentals_tenants_insert on public.rentals_tenants
  for insert to authenticated with check (public.rentals_can_administer(organization_id));
create policy rentals_tenants_update on public.rentals_tenants
  for update to authenticated using (public.rentals_can_administer(organization_id))
  with check (public.rentals_can_administer(organization_id));

drop policy if exists rentals_leases_access on public.rentals_leases;
create policy rentals_leases_select on public.rentals_leases
  for select to authenticated using (public.rentals_is_member(organization_id));
create policy rentals_leases_insert on public.rentals_leases
  for insert to authenticated with check (public.rentals_can_administer(organization_id));
create policy rentals_leases_update on public.rentals_leases
  for update to authenticated using (public.rentals_can_administer(organization_id))
  with check (public.rentals_can_administer(organization_id));

-- Financial operations are available to accountants as well as owners/managers.
drop policy if exists rentals_charges_access on public.rentals_charges;
create policy rentals_charges_select on public.rentals_charges
  for select to authenticated using (public.rentals_is_member(organization_id));
create policy rentals_charges_insert on public.rentals_charges
  for insert to authenticated with check (public.rentals_can_manage_finances(organization_id));
create policy rentals_charges_update on public.rentals_charges
  for update to authenticated using (public.rentals_can_manage_finances(organization_id))
  with check (public.rentals_can_manage_finances(organization_id));

drop policy if exists rentals_payments_access on public.rentals_payments;
create policy rentals_payments_select on public.rentals_payments
  for select to authenticated using (public.rentals_is_member(organization_id));
create policy rentals_payments_insert on public.rentals_payments
  for insert to authenticated with check (public.rentals_can_manage_finances(organization_id));
create policy rentals_payments_update on public.rentals_payments
  for update to authenticated using (public.rentals_can_manage_finances(organization_id))
  with check (public.rentals_can_manage_finances(organization_id));

drop policy if exists rentals_payment_allocations_access on public.rentals_payment_allocations;
create policy rentals_allocations_select on public.rentals_payment_allocations
  for select to authenticated using (public.rentals_is_member(organization_id));
create policy rentals_allocations_insert on public.rentals_payment_allocations
  for insert to authenticated with check (public.rentals_can_manage_finances(organization_id));
create policy rentals_allocations_update on public.rentals_payment_allocations
  for update to authenticated using (public.rentals_can_manage_finances(organization_id))
  with check (public.rentals_can_manage_finances(organization_id));

drop policy if exists rentals_deposits_access on public.rentals_deposits;
create policy rentals_deposits_select on public.rentals_deposits
  for select to authenticated using (public.rentals_is_member(organization_id));
create policy rentals_deposits_insert on public.rentals_deposits
  for insert to authenticated with check (public.rentals_can_manage_finances(organization_id));
create policy rentals_deposits_update on public.rentals_deposits
  for update to authenticated using (public.rentals_can_manage_finances(organization_id))
  with check (public.rentals_can_manage_finances(organization_id));

-- Only managers can manage maintenance records in the first release.
drop policy if exists rentals_maintenance_access on public.rentals_maintenance;
create policy rentals_maintenance_select on public.rentals_maintenance
  for select to authenticated using (public.rentals_is_member(organization_id));
create policy rentals_maintenance_insert on public.rentals_maintenance
  for insert to authenticated with check (public.rentals_can_administer(organization_id));
create policy rentals_maintenance_update on public.rentals_maintenance
  for update to authenticated using (public.rentals_can_administer(organization_id))
  with check (public.rentals_can_administer(organization_id));

-- Prevent members from fabricating or editing audit events directly.
drop policy if exists rentals_audit_insert on public.rentals_audit_log;
revoke insert on public.rentals_audit_log from authenticated;
