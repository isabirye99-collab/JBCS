-- Correct cross-workspace foreign-key checks in Clinic RLS policies.
-- The prior predicates accidentally compared a referenced row's workspace_id to itself.
drop policy if exists clinic_appointments_insert on public.clinic_appointments;
create policy clinic_appointments_insert on public.clinic_appointments for insert to authenticated
with check (
  public.has_clinic_workspace_access(workspace_id)
  and exists (
    select 1 from public.patients p
    where p.id = clinic_appointments.patient_id
      and p.workspace_id = clinic_appointments.workspace_id
  )
);
drop policy if exists clinic_appointments_update on public.clinic_appointments;
create policy clinic_appointments_update on public.clinic_appointments for update to authenticated
using (public.has_clinic_workspace_access(workspace_id))
with check (
  public.has_clinic_workspace_access(workspace_id)
  and exists (
    select 1 from public.patients p
    where p.id = clinic_appointments.patient_id
      and p.workspace_id = clinic_appointments.workspace_id
  )
);

drop policy if exists clinic_charges_insert on public.clinic_charges;
create policy clinic_charges_insert on public.clinic_charges for insert to authenticated
with check (
  public.has_clinic_workspace_access(workspace_id)
  and exists (
    select 1 from public.patients p
    where p.id = clinic_charges.patient_id
      and p.workspace_id = clinic_charges.workspace_id
  )
  and (
    appointment_id is null
    or exists (
      select 1 from public.clinic_appointments a
      where a.id = clinic_charges.appointment_id
        and a.patient_id = clinic_charges.patient_id
        and a.workspace_id = clinic_charges.workspace_id
    )
  )
);

drop policy if exists clinic_consultations_insert on public.clinic_consultations;
create policy clinic_consultations_insert on public.clinic_consultations for insert to authenticated
with check (
  public.has_clinic_workspace_access(workspace_id)
  and (clinician_id is null or clinician_id = auth.uid())
  and exists (
    select 1 from public.patients p
    where p.id = clinic_consultations.patient_id
      and p.workspace_id = clinic_consultations.workspace_id
  )
  and (
    appointment_id is null
    or exists (
      select 1 from public.clinic_appointments a
      where a.id = clinic_consultations.appointment_id
        and a.patient_id = clinic_consultations.patient_id
        and a.workspace_id = clinic_consultations.workspace_id
    )
  )
);
drop policy if exists clinic_consultations_update_drafts on public.clinic_consultations;
create policy clinic_consultations_update_drafts on public.clinic_consultations for update to authenticated
using (
  public.has_clinic_workspace_access(workspace_id)
  and status = 'draft'
  and clinician_id = auth.uid()
)
with check (
  public.has_clinic_workspace_access(workspace_id)
  and status in ('draft','finalized')
  and clinician_id = auth.uid()
  and exists (
    select 1 from public.patients p
    where p.id = clinic_consultations.patient_id
      and p.workspace_id = clinic_consultations.workspace_id
  )
  and (
    appointment_id is null
    or exists (
      select 1 from public.clinic_appointments a
      where a.id = clinic_consultations.appointment_id
        and a.patient_id = clinic_consultations.patient_id
        and a.workspace_id = clinic_consultations.workspace_id
    )
  )
);

drop policy if exists clinic_lab_orders_insert on public.clinic_lab_orders;
create policy clinic_lab_orders_insert on public.clinic_lab_orders for insert to authenticated
with check (
  public.has_clinic_workspace_access(workspace_id)
  and (ordered_by is null or ordered_by = auth.uid())
  and exists (
    select 1 from public.patients p
    where p.id = clinic_lab_orders.patient_id
      and p.workspace_id = clinic_lab_orders.workspace_id
  )
  and (
    consultation_id is null
    or exists (
      select 1 from public.clinic_consultations c
      where c.id = clinic_lab_orders.consultation_id
        and c.patient_id = clinic_lab_orders.patient_id
        and c.workspace_id = clinic_lab_orders.workspace_id
    )
  )
);
drop policy if exists clinic_lab_orders_update on public.clinic_lab_orders;
create policy clinic_lab_orders_update on public.clinic_lab_orders for update to authenticated
using (
  public.has_clinic_workspace_access(workspace_id)
  and status <> 'completed'
  and exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = clinic_lab_orders.workspace_id
      and wm.user_id = auth.uid()
      and wm.is_active = true
      and wm.role in ('owner','admin','clinician','staff')
  )
)
with check (
  public.has_clinic_workspace_access(workspace_id)
  and status in ('ordered','collected','processing','completed','cancelled')
  and exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = clinic_lab_orders.workspace_id
      and wm.user_id = auth.uid()
      and wm.is_active = true
      and wm.role in ('owner','admin','clinician','staff')
  )
  and exists (
    select 1 from public.patients p
    where p.id = clinic_lab_orders.patient_id
      and p.workspace_id = clinic_lab_orders.workspace_id
  )
  and (
    consultation_id is null
    or exists (
      select 1 from public.clinic_consultations c
      where c.id = clinic_lab_orders.consultation_id
        and c.patient_id = clinic_lab_orders.patient_id
        and c.workspace_id = clinic_lab_orders.workspace_id
    )
  )
);

drop policy if exists clinic_receipts_insert on public.clinic_receipts;
create policy clinic_receipts_insert on public.clinic_receipts for insert to authenticated
with check (
  public.has_clinic_workspace_access(workspace_id)
  and exists (
    select 1 from public.patients p
    where p.id = clinic_receipts.patient_id
      and p.workspace_id = clinic_receipts.workspace_id
  )
  and (
    charge_id is null
    or exists (
      select 1 from public.clinic_charges c
      where c.id = clinic_receipts.charge_id
        and c.workspace_id = clinic_receipts.workspace_id
        and c.patient_id = clinic_receipts.patient_id
    )
  )
);
