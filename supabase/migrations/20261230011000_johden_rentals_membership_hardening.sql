-- Tighten membership administration: accountants may manage financial records,
-- but only owners/property managers can invite or change organisation members.
create or replace function public.rentals_can_manage_members(target_organization uuid)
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
      and m.role in ('owner','property_manager')
  );
$$;

revoke all on function public.rentals_can_manage_members(uuid) from public;
grant execute on function public.rentals_can_manage_members(uuid) to authenticated;

drop policy if exists rentals_members_manage on public.rentals_members;
create policy rentals_members_manage on public.rentals_members
  for insert to authenticated
  with check (public.rentals_can_manage_members(organization_id));

create policy rentals_members_update on public.rentals_members
  for update to authenticated
  using (public.rentals_can_manage_members(organization_id))
  with check (public.rentals_can_manage_members(organization_id));

-- Membership rows cannot be deleted; deactivate them to preserve auditability.
