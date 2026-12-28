-- Tighten direct authenticated updates to staged clinic clinical records.
-- API routes use the service role only after checking the signed-in session and workspace.
-- Staged only: do not apply to a live database without explicit approval.

drop policy if exists clinic_consultations_update_drafts on public.clinic_consultations;
create policy clinic_consultations_update_drafts on public.clinic_consultations
for update to authenticated
using (
  public.has_clinic_workspace_access(workspace_id)
  and status = 'draft'
  and clinician_id = auth.uid()
)
with check (
  public.has_clinic_workspace_access(workspace_id)
  and status in ('draft', 'finalized')
  and clinician_id = auth.uid()
  and exists (
    select 1 from public.patients p
    where p.id = patient_id and p.workspace_id = workspace_id
  )
  and (
    appointment_id is null
    or exists (
      select 1 from public.clinic_appointments a
      where a.id = appointment_id
        and a.patient_id = patient_id
        and a.workspace_id = workspace_id
    )
  )
);

drop policy if exists clinic_lab_orders_update on public.clinic_lab_orders;
create policy clinic_lab_orders_update on public.clinic_lab_orders
for update to authenticated
using (
  public.has_clinic_workspace_access(workspace_id)
  and status <> 'completed'
  and exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = clinic_lab_orders.workspace_id
      and wm.user_id = auth.uid()
      and wm.is_active = true
      and wm.role in ('owner', 'admin', 'clinician', 'staff')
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
      and wm.role in ('owner', 'admin', 'clinician', 'staff')
  )
  and exists (
    select 1 from public.patients p
    where p.id = patient_id and p.workspace_id = workspace_id
  )
  and (
    consultation_id is null
    or exists (
      select 1 from public.clinic_consultations c
      where c.id = consultation_id
        and c.patient_id = patient_id
        and c.workspace_id = workspace_id
    )
  )
);

comment on policy clinic_consultations_update_drafts on public.clinic_consultations is
  'Only the assigned clinician can edit or finalize their own draft consultation.';
comment on policy clinic_lab_orders_update on public.clinic_lab_orders is
  'Only active clinic owners, admins, clinicians, and staff may update non-completed lab orders.';
