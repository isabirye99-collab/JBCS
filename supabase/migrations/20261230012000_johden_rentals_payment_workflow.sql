-- Transaction-safe payment recording for Johden Rentals.
-- Review and test in a non-production Supabase project before applying anywhere.
-- Does not touch Finance tables.

create table if not exists public.rentals_receipt_counters (
  organization_id uuid primary key references public.rentals_organizations(id) on delete restrict,
  next_number bigint not null default 1 check (next_number > 0),
  updated_at timestamptz not null default now()
);

alter table public.rentals_receipt_counters enable row level security;
revoke all on public.rentals_receipt_counters from anon, authenticated;
grant select, insert, update on public.rentals_receipt_counters to service_role;

create or replace function public.rentals_record_payment(
  p_organization_id uuid,
  p_tenant_id uuid,
  p_lease_id uuid,
  p_payment_date date,
  p_amount numeric,
  p_method text,
  p_reference text,
  p_notes text,
  p_allocations jsonb
)
returns table(payment_id uuid, receipt_number text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_payment_id uuid := gen_random_uuid();
  v_receipt_number text;
  v_next bigint;
  v_item jsonb;
  v_charge_id uuid;
  v_allocation numeric(18,2);
  v_total numeric(18,2) := 0;
  v_charge record;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if not exists (
    select 1
    from public.rentals_members m
    join public.rentals_organizations o on o.id = m.organization_id
    where m.organization_id = p_organization_id
      and m.user_id = v_actor
      and m.is_active
      and o.status = 'active'
      and m.role in ('owner','property_manager','accountant')
  ) then
    raise exception 'You are not authorised to record payments for this workspace' using errcode = '42501';
  end if;

  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) then
    raise exception 'Payment amount must be positive and use at most two decimal places';
  end if;
  if p_method not in ('cash','bank_transfer','mobile_money','cheque','other') then
    raise exception 'Unsupported payment method';
  end if;
  if jsonb_typeof(p_allocations) <> 'array' or jsonb_array_length(p_allocations) = 0 then
    raise exception 'At least one charge allocation is required';
  end if;

  if not exists (
    select 1 from public.rentals_tenants t
    where t.id = p_tenant_id and t.organization_id = p_organization_id
  ) then
    raise exception 'Tenant not found in this workspace';
  end if;

  if p_lease_id is not null and not exists (
    select 1 from public.rentals_leases l
    where l.id = p_lease_id
      and l.organization_id = p_organization_id
      and l.tenant_id = p_tenant_id
  ) then
    raise exception 'Lease does not belong to this tenant and workspace';
  end if;

  -- Validate the full allocation before inserting any payment records.
  for v_item in select value from jsonb_array_elements(p_allocations)
  loop
    v_charge_id := (v_item->>'charge_id')::uuid;
    v_allocation := (v_item->>'amount')::numeric;
    if v_allocation is null or v_allocation <= 0 or v_allocation <> round(v_allocation, 2) then
      raise exception 'Each allocation must be positive and use at most two decimal places';
    end if;

    select c.* into v_charge
    from public.rentals_charges c
    where c.id = v_charge_id
      and c.organization_id = p_organization_id
      and c.status in ('open','partially_paid')
      and (p_lease_id is null or c.lease_id = p_lease_id)
    for update;

    if not found then
      raise exception 'An allocated charge was not found or is not payable';
    end if;
    if v_allocation > (v_charge.amount - v_charge.amount_paid) then
      raise exception 'An allocation exceeds the remaining balance on charge %', v_charge_id;
    end if;
    if not exists (
      select 1 from public.rentals_leases l
      where l.id = v_charge.lease_id
        and l.organization_id = p_organization_id
        and l.tenant_id = p_tenant_id
    ) then
      raise exception 'Charge does not belong to the selected tenant';
    end if;
    v_total := v_total + v_allocation;
  end loop;

  if v_total <> p_amount then
    raise exception 'Allocated amount (%) must equal payment amount (%)', v_total, p_amount;
  end if;

  insert into public.rentals_receipt_counters(organization_id, next_number)
  values (p_organization_id, 1)
  on conflict (organization_id) do nothing;

  update public.rentals_receipt_counters
    set next_number = next_number + 1, updated_at = now()
    where organization_id = p_organization_id
    returning next_number - 1 into v_next;

  v_receipt_number := 'JBR-' || upper(substr(replace(p_organization_id::text, '-', ''), 1, 6)) || '-' || lpad(v_next::text, 7, '0');

  insert into public.rentals_payments (
    id, organization_id, tenant_id, lease_id, receipt_number, payment_date,
    amount, method, reference, notes, recorded_by
  ) values (
    v_payment_id, p_organization_id, p_tenant_id, p_lease_id, v_receipt_number,
    coalesce(p_payment_date, current_date), p_amount, p_method, nullif(trim(p_reference), ''),
    nullif(trim(p_notes), ''), v_actor
  );

  for v_item in select value from jsonb_array_elements(p_allocations)
  loop
    v_charge_id := (v_item->>'charge_id')::uuid;
    v_allocation := (v_item->>'amount')::numeric;

    insert into public.rentals_payment_allocations (
      organization_id, payment_id, charge_id, amount
    ) values (p_organization_id, v_payment_id, v_charge_id, v_allocation);

    update public.rentals_charges c
      set amount_paid = c.amount_paid + v_allocation,
          status = case
            when c.amount_paid + v_allocation >= c.amount then 'paid'
            else 'partially_paid'
          end,
          updated_at = now()
      where c.id = v_charge_id and c.organization_id = p_organization_id;
  end loop;

  insert into public.rentals_audit_log (
    organization_id, actor_id, action, entity_type, entity_id, reason, after_data
  ) values (
    p_organization_id, v_actor, 'payment_recorded', 'payment', v_payment_id,
    'Payment recorded through rentals_record_payment',
    jsonb_build_object('receipt_number', v_receipt_number, 'amount', p_amount, 'method', p_method)
  );

  return query select v_payment_id, v_receipt_number;
end;
$$;

revoke all on function public.rentals_record_payment(uuid, uuid, uuid, date, numeric, text, text, text, jsonb) from public, anon;
grant execute on function public.rentals_record_payment(uuid, uuid, uuid, date, numeric, text, text, text, jsonb) to authenticated;

comment on function public.rentals_record_payment(uuid, uuid, uuid, date, numeric, text, text, text, jsonb)
is 'Atomically records a Rentals payment, allocates it to open charges, updates charge balances, generates a stable receipt number, and records an audit event.';
