-- Clinic consultation records (staged only; do not apply to the live database without approval).
-- Each consultation belongs to one clinic workspace and patient. Finalized records are
-- intended to become immutable through the application workflow and audit controls.

create table if not exists public.clinic_consultations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.business_workspaces(id),
  patient_id uuid not null references public.patients(id),
  appointment_id uuid null references public.clinic_appointments(id),
  clinician_id uuid null references auth.users(id),
  consultation_at timestamptz not null default now(),
  chief_complaint text not null,
  history_of_present_illness text null,
  examination_notes text null,
  diagnosis text null,
  treatment_plan text null,
  follow_up_date date null,
  status text not null default 'draft'
    check (status in ('draft', 'finalized')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clinic_consultations_complaint_nonempty
    check (length(trim(chief_complaint)) > 0)
);

create index if not exists clinic_consultations_workspace_date_idx
  on public.clinic_consultations (workspace_id, consultation_at desc);
create index if not exists clinic_consultations_patient_date_idx
  on public.clinic_consultations (patient_id, consultation_at desc);

alter table public.clinic_consultations enable row level security;
revoke all on table public.clinic_consultations from anon;
grant select, insert, update on table public.clinic_consultations to authenticated;

drop policy if exists clinic_consultations_select on public.clinic_consultations;
create policy clinic_consultations_select on public.clinic_consultations
for select to authenticated
using (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_consultations_insert on public.clinic_consultations;
create policy clinic_consultations_insert on public.clinic_consultations
for insert to authenticated
with check (
  public.has_clinic_workspace_access(workspace_id)
  and (clinician_id is null or clinician_id = auth.uid())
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

drop policy if exists clinic_consultations_update_drafts on public.clinic_consultations;
create policy clinic_consultations_update_drafts on public.clinic_consultations
for update to authenticated
using (
  public.has_clinic_workspace_access(workspace_id)
  and status = 'draft'
)
with check (
  public.has_clinic_workspace_access(workspace_id)
  and status in ('draft', 'finalized')
  and (clinician_id is null or clinician_id = auth.uid())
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

comment on table public.clinic_consultations is
  'Clinic consultation notes. Migration is staged and must be reviewed before application.';
