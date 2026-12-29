create or replace function public.clinic_dispense_medication(
 p_workspace_id uuid,
 p_item_id uuid,
 p_patient_id uuid,
 p_quantity numeric,
 p_reference text default null,
 p_notes text default null,
 p_actor_id uuid default null
)
returns public.clinic_pharmacy_transactions
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
 v_item public.clinic_pharmacy_items;
 v_tx public.clinic_pharmacy_transactions;
begin
 if coalesce(auth.role(),'') <> 'service_role'
   and (not public.has_clinic_workspace_access(p_workspace_id)
     or (p_actor_id is not null and p_actor_id <> auth.uid())) then
   raise exception 'Clinic access denied.' using errcode='42501';
 end if;
 if p_quantity is null or p_quantity <= 0 then
   raise exception 'Quantity must be greater than zero.' using errcode='22023';
 end if;
 if p_patient_id is not null and not exists (
   select 1 from public.patients p
   where p.id = p_patient_id and p.workspace_id = p_workspace_id
 ) then
   raise exception 'Patient not found in this clinic.' using errcode='P0002';
 end if;
 update public.clinic_pharmacy_items
 set quantity_on_hand = quantity_on_hand - p_quantity, updated_at = now()
 where id = p_item_id and workspace_id = p_workspace_id
   and is_active and quantity_on_hand >= p_quantity
 returning * into v_item;
 if not found then
   raise exception 'Medicine is unavailable or stock is insufficient.' using errcode='P0001';
 end if;
 insert into public.clinic_pharmacy_transactions(
   workspace_id,item_id,patient_id,transaction_type,quantity,unit_price,currency,reference,notes,performed_by
 ) values (
   p_workspace_id,p_item_id,p_patient_id,'dispense',p_quantity,v_item.unit_price,v_item.currency,
   nullif(trim(p_reference),''),nullif(trim(p_notes),''),coalesce(p_actor_id,auth.uid())
 ) returning * into v_tx;
 return v_tx;
end
$function$;