-- Clinic access hardening for the shared JBCS database.
-- This migration is intentionally not applied to the live database by this change.
-- Access remains denied until the Clinic app is explicitly enabled in the Control Centre
-- and a user has both an active workspace membership and an active Clinic app grant.

create or replace function public.has_clinic_workspace_access(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    auth.uid() is not null
    and exists (
      select 1
      from public.business_workspaces bw
      join public.workspace_members wm
        on wm.workspace_id = bw.id
       and wm.user_id = auth.uid()
       and wm.is_active = true
      join public.jbcs_applications ja
        on ja.slug = 'clinic'
       and ja.is_active = true
      join public.jbcs_user_app_access ua
        on ua.application_id = ja.id
       and ua.user_id = auth.uid()
       and ua.is_active = true
      where bw.id = p_workspace_id
        and bw.is_active = true
        and bw.workspace_type in ('medical_center', 'clinic')
    );
$$;

revoke all on function public.has_clinic_workspace_access(uuid) from public, anon;
grant execute on function public.has_clinic_workspace_access(uuid) to authenticated;

-- RLS policies are workspace-scoped. Related rows must point to a patient/appointment
-- in the same workspace so that a valid row cannot be attached across clinic tenants.
do $clinic_rls$
declare
  t text;
begin
  foreach t in array array[
    'patients',
    'clinic_appointments',
    'clinic_charges',
    'clinic_receipts',
    'inventory_items'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
  end loop;
end
$clinic_rls$;

drop policy if exists clinic_patients_select on public.patients;
create policy clinic_patients_select on public.patients
for select to authenticated
using (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_patients_insert on public.patients;
create policy clinic_patients_insert on public.patients
for insert to authenticated
with check (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_patients_update on public.patients;
create policy clinic_patients_update on public.patients
for update to authenticated
using (public.has_clinic_workspace_access(workspace_id))
with check (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_patients_delete on public.patients;
create policy clinic_patients_delete on public.patients
for delete to authenticated
using (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_appointments_select on public.clinic_appointments;
create policy clinic_appointments_select on public.clinic_appointments
for select to authenticated
using (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_appointments_insert on public.clinic_appointments;
create policy clinic_appointments_insert on public.clinic_appointments
for insert to authenticated
with check (
  public.has_clinic_workspace_access(workspace_id)
  and exists (
    select 1 from public.patients p
    where p.id = patient_id and p.workspace_id = workspace_id
  )
);

drop policy if exists clinic_appointments_update on public.clinic_appointments;
create policy clinic_appointments_update on public.clinic_appointments
for update to authenticated
using (public.has_clinic_workspace_access(workspace_id))
with check (
  public.has_clinic_workspace_access(workspace_id)
  and exists (
    select 1 from public.patients p
    where p.id = patient_id and p.workspace_id = workspace_id
  )
);

drop policy if exists clinic_appointments_delete on public.clinic_appointments;
create policy clinic_appointments_delete on public.clinic_appointments
for delete to authenticated
using (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_charges_select on public.clinic_charges;
create policy clinic_charges_select on public.clinic_charges
for select to authenticated
using (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_charges_insert on public.clinic_charges;
create policy clinic_charges_insert on public.clinic_charges
for insert to authenticated
with check (
  public.has_clinic_workspace_access(workspace_id)
  and exists (
    select 1 from public.patients p
    where p.id = patient_id and p.workspace_id = workspace_id
  )
  and (
    appointment_id is null
    or exists (
      select 1 from public.clinic_appointments a
      where a.id = appointment_id and a.workspace_id = workspace_id
    )
  )
);

drop policy if exists clinic_charges_update on public.clinic_charges;
create policy clinic_charges_update on public.clinic_charges
for update to authenticated
using (public.has_clinic_workspace_access(workspace_id))
with check (
  public.has_clinic_workspace_access(workspace_id)
  and exists (
    select 1 from public.patients p
    where p.id = patient_id and p.workspace_id = workspace_id
  )
  and (
    appointment_id is null
    or exists (
      select 1 from public.clinic_appointments a
      where a.id = appointment_id and a.workspace_id = workspace_id
    )
  )
);

drop policy if exists clinic_charges_delete on public.clinic_charges;
create policy clinic_charges_delete on public.clinic_charges
for delete to authenticated
using (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_receipts_select on public.clinic_receipts;
create policy clinic_receipts_select on public.clinic_receipts
for select to authenticated
using (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_receipts_insert on public.clinic_receipts;
create policy clinic_receipts_insert on public.clinic_receipts
for insert to authenticated
with check (
  public.has_clinic_workspace_access(workspace_id)
  and exists (
    select 1 from public.patients p
    where p.id = patient_id and p.workspace_id = workspace_id
  )
  and (
    charge_id is null
    or exists (
      select 1 from public.clinic_charges c
      where c.id = charge_id and c.workspace_id = workspace_id and c.patient_id = patient_id
    )
  )
);

drop policy if exists clinic_receipts_update on public.clinic_receipts;
create policy clinic_receipts_update on public.clinic_receipts
for update to authenticated
using (public.has_clinic_workspace_access(workspace_id))
with check (
  public.has_clinic_workspace_access(workspace_id)
  and exists (
    select 1 from public.patients p
    where p.id = patient_id and p.workspace_id = workspace_id
  )
  and (
    charge_id is null
    or exists (
      select 1 from public.clinic_charges c
      where c.id = charge_id and c.workspace_id = workspace_id and c.patient_id = patient_id
    )
  )
);

drop policy if exists clinic_receipts_delete on public.clinic_receipts;
create policy clinic_receipts_delete on public.clinic_receipts
for delete to authenticated
using (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_inventory_select on public.inventory_items;
create policy clinic_inventory_select on public.inventory_items
for select to authenticated
using (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_inventory_insert on public.inventory_items;
create policy clinic_inventory_insert on public.inventory_items
for insert to authenticated
with check (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_inventory_update on public.inventory_items;
create policy clinic_inventory_update on public.inventory_items
for update to authenticated
using (public.has_clinic_workspace_access(workspace_id))
with check (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_inventory_delete on public.inventory_items;
create policy clinic_inventory_delete on public.inventory_items
for delete to authenticated
using (public.has_clinic_workspace_access(workspace_id));
