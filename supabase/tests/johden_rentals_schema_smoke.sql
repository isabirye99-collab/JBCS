-- Smoke checks for Johden Rentals foundation.
-- Run ONLY in a disposable/test database after applying the Rentals migrations there.
-- Read-only assertions; this file does not insert fixtures or change schema/data.

do $$
declare
  required_table text;
  required_tables text[] := array[
    'rentals_organizations','rentals_members','rentals_properties','rentals_owners',
    'rentals_property_owners','rentals_units','rentals_tenants','rentals_leases',
    'rentals_charges','rentals_payments','rentals_payment_allocations',
    'rentals_deposits','rentals_maintenance','rentals_audit_log','rentals_receipt_counters'
  ];
begin
  foreach required_table in array required_tables loop
    if to_regclass('public.' || required_table) is null then
      raise exception 'Missing required Rentals table: %', required_table;
    end if;
    if not exists (
      select 1 from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = required_table and c.relrowsecurity
    ) then
      raise exception 'Row-level security is not enabled on public.%', required_table;
    end if;
  end loop;

  if to_regprocedure('public.rentals_record_payment(uuid,uuid,uuid,date,numeric,text,text,text,jsonb)') is null then
    raise exception 'Payment recording RPC is missing';
  end if;
  if to_regprocedure('public.rentals_set_billing_paused(uuid,uuid,boolean,text)') is null then
    raise exception 'Billing pause/resume RPC is missing';
  end if;
  if to_regprocedure('public.rentals_can_administer(uuid)') is null then
    raise exception 'Admin permission helper is missing';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.rentals_payments'::regclass
      and contype = 'u'
      and pg_get_constraintdef(oid) = 'UNIQUE (organization_id, receipt_number)'
  ) then
    raise exception 'Per-organisation receipt uniqueness constraint is missing';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.rentals_charges'::regclass
      and contype = 'u'
      and pg_get_constraintdef(oid) = 'UNIQUE (lease_id, charge_type, period_start, period_end)'
  ) then
    raise exception 'Charge-period duplicate protection constraint is missing';
  end if;

  if has_table_privilege('authenticated', 'public.rentals_receipt_counters', 'SELECT')
     or has_table_privilege('authenticated', 'public.rentals_receipt_counters', 'INSERT')
     or has_table_privilege('authenticated', 'public.rentals_receipt_counters', 'UPDATE') then
    raise exception 'Authenticated clients must not access receipt counters directly';
  end if;
end;
$$;
