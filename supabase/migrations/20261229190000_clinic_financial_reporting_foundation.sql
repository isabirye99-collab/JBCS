-- Clinic-only financial reporting foundation. No Finance application tables are changed.
alter table public.clinic_pharmacy_items
  add column if not exists cost_price numeric(14,2) not null default 0;
alter table public.clinic_pharmacy_transactions
  add column if not exists cost_price_snapshot numeric(14,2),
  add column if not exists payment_method text,
  add column if not exists payment_status text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='clinic_pharmacy_items_cost_price_nonnegative') then
    alter table public.clinic_pharmacy_items add constraint clinic_pharmacy_items_cost_price_nonnegative check (cost_price >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname='clinic_pharmacy_transactions_payment_status_check') then
    alter table public.clinic_pharmacy_transactions add constraint clinic_pharmacy_transactions_payment_status_check check (payment_status is null or payment_status in ('paid','unpaid','partial','unrecorded'));
  end if;
  if not exists (select 1 from pg_constraint where conname='clinic_pharmacy_transactions_payment_method_check') then
    alter table public.clinic_pharmacy_transactions add constraint clinic_pharmacy_transactions_payment_method_check check (payment_method is null or payment_method in ('cash','mobile_money','bank_transfer','card','other'));
  end if;
end $$;

create table if not exists public.clinic_expenses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
  expense_date date not null default current_date,
  category text not null,
  description text not null,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'UGX' check (currency in ('UGX','USD','KES','TZS','EUR','GBP')),
  payment_method text check (payment_method is null or payment_method in ('cash','mobile_money','bank_transfer','card','other')),
  reference text,
  notes text,
  recorded_by uuid,
  created_at timestamptz not null default now(),
  constraint clinic_expenses_category_nonempty check (length(trim(category)) > 0),
  constraint clinic_expenses_description_nonempty check (length(trim(description)) > 0)
);
create index if not exists clinic_expenses_workspace_date_idx on public.clinic_expenses(workspace_id, expense_date desc);
alter table public.clinic_expenses enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='clinic_expenses' and policyname='Clinic members read own workspace expenses') then
    create policy "Clinic members read own workspace expenses" on public.clinic_expenses for select to authenticated using (public.has_clinic_workspace_access(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='clinic_expenses' and policyname='Clinic finance roles insert own workspace expenses') then
    create policy "Clinic finance roles insert own workspace expenses" on public.clinic_expenses for insert to authenticated with check (public.has_clinic_workspace_access(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='clinic_expenses' and policyname='Clinic finance roles update own workspace expenses') then
    create policy "Clinic finance roles update own workspace expenses" on public.clinic_expenses for update to authenticated using (public.has_clinic_workspace_access(workspace_id)) with check (public.has_clinic_workspace_access(workspace_id));
  end if;
end $$;
grant select, insert, update on public.clinic_expenses to authenticated;
grant all on public.clinic_expenses to service_role;

create or replace function public.clinic_record_stock_in(
 p_workspace_id uuid,p_item_id uuid,p_quantity numeric,p_reference text default null,p_notes text default null,p_actor_id uuid default null
) returns public.clinic_pharmacy_items
language plpgsql security definer set search_path=public,pg_temp as $function$
declare v_item public.clinic_pharmacy_items;
begin
 if coalesce(auth.role(),'') <> 'service_role' and (not public.has_clinic_workspace_access(p_workspace_id) or (p_actor_id is not null and p_actor_id <> auth.uid())) then raise exception 'Clinic access denied.' using errcode='42501'; end if;
 if p_quantity is null or p_quantity<=0 then raise exception 'Quantity must be greater than zero.' using errcode='22023'; end if;
 update public.clinic_pharmacy_items set quantity_on_hand=quantity_on_hand+p_quantity,updated_at=now() where id=p_item_id and workspace_id=p_workspace_id and is_active returning * into v_item;
 if not found then raise exception 'Medicine not found or inactive.' using errcode='P0002'; end if;
 insert into public.clinic_pharmacy_transactions(workspace_id,item_id,transaction_type,quantity,unit_price,currency,cost_price_snapshot,payment_status,reference,notes,performed_by)
 values(p_workspace_id,p_item_id,'stock_in',p_quantity,v_item.unit_price,v_item.currency,v_item.cost_price,'unrecorded',nullif(trim(p_reference),''),nullif(trim(p_notes),''),coalesce(p_actor_id,auth.uid()));
 return v_item;
end $function$;

create or replace function public.clinic_dispense_medication(
 p_workspace_id uuid,p_item_id uuid,p_patient_id uuid,p_quantity numeric,p_reference text default null,p_notes text default null,p_actor_id uuid default null
) returns public.clinic_pharmacy_transactions
language plpgsql security definer set search_path=public,pg_temp as $function$
declare v_item public.clinic_pharmacy_items; v_tx public.clinic_pharmacy_transactions;
begin
 if coalesce(auth.role(),'') <> 'service_role' and (not public.has_clinic_workspace_access(p_workspace_id) or (p_actor_id is not null and p_actor_id <> auth.uid())) then raise exception 'Clinic access denied.' using errcode='42501'; end if;
 if p_quantity is null or p_quantity<=0 then raise exception 'Quantity must be greater than zero.' using errcode='22023'; end if;
 if p_patient_id is not null and not exists(select 1 from public.patients p where p.id=p_patient_id and p.workspace_id=p_workspace_id) then raise exception 'Patient not found in this clinic.' using errcode='P0002'; end if;
 update public.clinic_pharmacy_items set quantity_on_hand=quantity_on_hand-p_quantity,updated_at=now() where id=p_item_id and workspace_id=p_workspace_id and is_active and quantity_on_hand>=p_quantity returning * into v_item;
 if not found then raise exception 'Medicine is unavailable or stock is insufficient.' using errcode='P0001'; end if;
 insert into public.clinic_pharmacy_transactions(workspace_id,item_id,patient_id,transaction_type,quantity,unit_price,currency,cost_price_snapshot,payment_status,reference,notes,performed_by)
 values(p_workspace_id,p_item_id,p_patient_id,'dispense',p_quantity,v_item.unit_price,v_item.currency,v_item.cost_price,'unrecorded',nullif(trim(p_reference),''),nullif(trim(p_notes),''),coalesce(p_actor_id,auth.uid())) returning * into v_tx;
 return v_tx;
end $function$;

create or replace function public.clinic_dispense_medication(
 p_workspace_id uuid,p_item_id uuid,p_patient_id uuid,p_quantity numeric,p_reference text,p_notes text,p_actor_id uuid,p_payment_method text,p_payment_status text
) returns public.clinic_pharmacy_transactions
language plpgsql security definer set search_path=public,pg_temp as $function$
declare v_item public.clinic_pharmacy_items; v_tx public.clinic_pharmacy_transactions;
begin
 if coalesce(auth.role(),'') <> 'service_role' and (not public.has_clinic_workspace_access(p_workspace_id) or (p_actor_id is not null and p_actor_id <> auth.uid())) then raise exception 'Clinic access denied.' using errcode='42501'; end if;
 if p_quantity is null or p_quantity<=0 then raise exception 'Quantity must be greater than zero.' using errcode='22023'; end if;
 if p_payment_method not in ('cash','mobile_money','bank_transfer','card','other') then raise exception 'Invalid payment method.' using errcode='22023'; end if;
 if p_payment_status not in ('paid','unpaid','partial') then raise exception 'Invalid payment status.' using errcode='22023'; end if;
 if p_patient_id is not null and not exists(select 1 from public.patients p where p.id=p_patient_id and p.workspace_id=p_workspace_id) then raise exception 'Patient not found in this clinic.' using errcode='P0002'; end if;
 update public.clinic_pharmacy_items set quantity_on_hand=quantity_on_hand-p_quantity,updated_at=now() where id=p_item_id and workspace_id=p_workspace_id and is_active and quantity_on_hand>=p_quantity returning * into v_item;
 if not found then raise exception 'Medicine is unavailable or stock is insufficient.' using errcode='P0001'; end if;
 insert into public.clinic_pharmacy_transactions(workspace_id,item_id,patient_id,transaction_type,quantity,unit_price,currency,cost_price_snapshot,payment_method,payment_status,reference,notes,performed_by)
 values(p_workspace_id,p_item_id,p_patient_id,'dispense',p_quantity,v_item.unit_price,v_item.currency,v_item.cost_price,p_payment_method,p_payment_status,nullif(trim(p_reference),''),nullif(trim(p_notes),''),coalesce(p_actor_id,auth.uid())) returning * into v_tx;
 return v_tx;
end $function$;
revoke all on function public.clinic_dispense_medication(uuid,uuid,uuid,numeric,text,text,uuid,text,text) from public, anon, authenticated;
grant execute on function public.clinic_dispense_medication(uuid,uuid,uuid,numeric,text,text,uuid,text,text) to service_role;
