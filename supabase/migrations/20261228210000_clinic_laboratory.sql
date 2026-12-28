-- Laboratory orders and results for the Clinic module.
-- Staged only: review and approve before applying to any live database.

create table if not exists public.clinic_lab_orders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.business_workspaces(id),
  patient_id uuid not null references public.patients(id),
  consultation_id uuid null references public.clinic_consultations(id),
  test_name text not null,
  clinical_notes text null,
  priority text not null default 'routine' check (priority in ('routine','urgent')),
  status text not null default 'ordered'
    check (status in ('ordered','collected','processing','completed','cancelled')),
  result_value text null,
  result_units text null,
  reference_range text null,
  result_notes text null,
  ordered_by uuid null references auth.users(id),
  resulted_by uuid null references auth.users(id),
  ordered_at timestamptz not null default now(),
  resulted_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clinic_lab_test_name_nonempty check (length(trim(test_name)) > 0)
);

create index if not exists clinic_lab_orders_workspace_status_idx
  on public.clinic_lab_orders (workspace_id, status, ordered_at desc);
create index if not exists clinic_lab_orders_patient_date_idx
  on public.clinic_lab_orders (patient_id, ordered_at desc);

alter table public.clinic_lab_orders enable row level security;
revoke all on table public.clinic_lab_orders from anon;
grant select, insert, update on table public.clinic_lab_orders to authenticated;

drop policy if exists clinic_lab_orders_select on public.clinic_lab_orders;
create policy clinic_lab_orders_select on public.clinic_lab_orders
for select to authenticated
using (public.has_clinic_workspace_access(workspace_id));

drop policy if exists clinic_lab_orders_insert on public.clinic_lab_orders;
create policy clinic_lab_orders_insert on public.clinic_lab_orders
for insert to authenticated
with check (
  public.has_clinic_workspace_access(workspace_id)
  and (ordered_by is null or ordered_by = auth.uid())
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

drop policy if exists clinic_lab_orders_update on public.clinic_lab_orders;
create policy clinic_lab_orders_update on public.clinic_lab_orders
for update to authenticated
using (public.has_clinic_workspace_access(workspace_id) and status <> 'completed')
with check (
  public.has_clinic_workspace_access(workspace_id)
  and status in ('ordered','collected','processing','completed','cancelled')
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

comment on table public.clinic_lab_orders is
  'Clinic laboratory orders and results; migration staged pending explicit approval.';
