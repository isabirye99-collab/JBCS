-- Clinic pharmacy stock and dispensing. Staged only; do not apply without approval.
create table if not exists public.clinic_pharmacy_items (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.business_workspaces(id),
 item_name text not null check(length(trim(item_name))>0),
 sku text, batch_number text, expiry_date date, unit text not null default 'unit',
 quantity_on_hand numeric(14,3) not null default 0 check(quantity_on_hand>=0),
 reorder_level numeric(14,3) not null default 0 check(reorder_level>=0),
 unit_price numeric(14,2) not null default 0 check(unit_price>=0),
 currency text not null default 'UGX' check(currency in('UGX','USD','KES','TZS','EUR','GBP')),
 is_active boolean not null default true, created_by uuid references auth.users(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists clinic_pharmacy_items_sku_uidx on public.clinic_pharmacy_items(workspace_id,lower(sku)) where sku is not null and trim(sku)<>'';
create index if not exists clinic_pharmacy_items_name_idx on public.clinic_pharmacy_items(workspace_id,lower(item_name));
create table if not exists public.clinic_pharmacy_transactions (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.business_workspaces(id),
 item_id uuid not null references public.clinic_pharmacy_items(id), patient_id uuid references public.patients(id),
 transaction_type text not null check(transaction_type in('stock_in','dispense','adjustment')),
 quantity numeric(14,3) not null check(quantity>0), unit_price numeric(14,2) not null default 0 check(unit_price>=0),
 currency text not null default 'UGX' check(currency in('UGX','USD','KES','TZS','EUR','GBP')),
 reference text, notes text, performed_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create index if not exists clinic_pharmacy_tx_workspace_date_idx on public.clinic_pharmacy_transactions(workspace_id,created_at desc);
create index if not exists clinic_pharmacy_tx_item_date_idx on public.clinic_pharmacy_transactions(item_id,created_at desc);
alter table public.clinic_pharmacy_items enable row level security;
alter table public.clinic_pharmacy_transactions enable row level security;
revoke all on public.clinic_pharmacy_items,public.clinic_pharmacy_transactions from anon;
grant select,insert,update on public.clinic_pharmacy_items to authenticated;
grant select,insert on public.clinic_pharmacy_transactions to authenticated;
drop policy if exists clinic_pharmacy_items_select on public.clinic_pharmacy_items;
create policy clinic_pharmacy_items_select on public.clinic_pharmacy_items for select to authenticated using(public.has_clinic_workspace_access(workspace_id));
drop policy if exists clinic_pharmacy_items_insert on public.clinic_pharmacy_items;
create policy clinic_pharmacy_items_insert on public.clinic_pharmacy_items for insert to authenticated with check(public.has_clinic_workspace_access(workspace_id) and (created_by is null or created_by=auth.uid()));
drop policy if exists clinic_pharmacy_items_update on public.clinic_pharmacy_items;
create policy clinic_pharmacy_items_update on public.clinic_pharmacy_items for update to authenticated using(public.has_clinic_workspace_access(workspace_id)) with check(public.has_clinic_workspace_access(workspace_id));
drop policy if exists clinic_pharmacy_tx_select on public.clinic_pharmacy_transactions;
create policy clinic_pharmacy_tx_select on public.clinic_pharmacy_transactions for select to authenticated using(public.has_clinic_workspace_access(workspace_id));
drop policy if exists clinic_pharmacy_tx_insert on public.clinic_pharmacy_transactions;
create policy clinic_pharmacy_tx_insert on public.clinic_pharmacy_transactions for insert to authenticated with check(public.has_clinic_workspace_access(workspace_id) and (performed_by is null or performed_by=auth.uid()) and exists(select 1 from public.clinic_pharmacy_items i where i.id=item_id and i.workspace_id=workspace_id) and (patient_id is null or exists(select 1 from public.patients p where p.id=patient_id and p.workspace_id=workspace_id)));
create or replace function public.clinic_record_stock_in(p_workspace_id uuid,p_item_id uuid,p_quantity numeric,p_reference text default null,p_notes text default null)
returns public.clinic_pharmacy_items language plpgsql security definer set search_path=public,pg_temp as $$
declare v_item public.clinic_pharmacy_items;
begin
 if coalesce(auth.role(),'') <> 'service_role' and not public.has_clinic_workspace_access(p_workspace_id) then raise exception 'Clinic access denied.' using errcode='42501'; end if;
 if p_quantity is null or p_quantity<=0 then raise exception 'Quantity must be greater than zero.' using errcode='22023'; end if;
 update public.clinic_pharmacy_items set quantity_on_hand=quantity_on_hand+p_quantity,updated_at=now() where id=p_item_id and workspace_id=p_workspace_id and is_active returning * into v_item;
 if not found then raise exception 'Medicine not found or inactive.' using errcode='P0002'; end if;
 insert into public.clinic_pharmacy_transactions(workspace_id,item_id,transaction_type,quantity,unit_price,currency,reference,notes,performed_by) values(p_workspace_id,p_item_id,'stock_in',p_quantity,v_item.unit_price,v_item.currency,nullif(trim(p_reference),''),nullif(trim(p_notes),''),auth.uid());
 return v_item;
end $$;
create or replace function public.clinic_dispense_medication(p_workspace_id uuid,p_item_id uuid,p_patient_id uuid,p_quantity numeric,p_reference text default null,p_notes text default null)
returns public.clinic_pharmacy_transactions language plpgsql security definer set search_path=public,pg_temp as $$
declare v_item public.clinic_pharmacy_items; v_tx public.clinic_pharmacy_transactions;
begin
 if not public.has_clinic_workspace_access(p_workspace_id) then raise exception 'Clinic access denied.' using errcode='42501'; end if;
 if p_quantity is null or p_quantity<=0 then raise exception 'Quantity must be greater than zero.' using errcode='22023'; end if;
 if not exists(select 1 from public.patients p where p.id=p_patient_id and p.workspace_id=p_workspace_id) then raise exception 'Patient not found in this clinic.' using errcode='P0002'; end if;
 update public.clinic_pharmacy_items set quantity_on_hand=quantity_on_hand-p_quantity,updated_at=now() where id=p_item_id and workspace_id=p_workspace_id and is_active and quantity_on_hand>=p_quantity returning * into v_item;
 if not found then raise exception 'Medicine is unavailable or stock is insufficient.' using errcode='P0001'; end if;
 insert into public.clinic_pharmacy_transactions(workspace_id,item_id,patient_id,transaction_type,quantity,unit_price,currency,reference,notes,performed_by) values(p_workspace_id,p_item_id,p_patient_id,'dispense',p_quantity,v_item.unit_price,v_item.currency,nullif(trim(p_reference),''),nullif(trim(p_notes),''),auth.uid()) returning * into v_tx;
 return v_tx;
end $$;
revoke all on function public.clinic_record_stock_in(uuid,uuid,numeric,text,text) from public,anon;
revoke all on function public.clinic_dispense_medication(uuid,uuid,uuid,numeric,text,text) from public,anon;
grant execute on function public.clinic_record_stock_in(uuid,uuid,numeric,text,text) to authenticated;
grant execute on function public.clinic_dispense_medication(uuid,uuid,uuid,numeric,text,text) to authenticated;
comment on table public.clinic_pharmacy_transactions is 'Append-only clinic pharmacy stock movement audit trail.';