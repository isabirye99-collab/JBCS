-- Audited lease billing pause/resume controls for Johden Rentals.
-- Review/test in an isolated Supabase project before applying. Does not touch Finance.

create or replace function public.rentals_set_billing_paused(
  p_organization_id uuid,
  p_lease_id uuid,
  p_paused boolean,
  p_reason text
)
returns table(lease_id uuid, billing_paused_at timestamptz, billing_pause_reason text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_lease public.rentals_leases%rowtype;
  v_before jsonb;
  v_after jsonb;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if not public.rentals_can_administer(p_organization_id) then
    raise exception 'Only an owner or property manager may pause or resume billing' using errcode = '42501';
  end if;

  if v_reason is null or length(v_reason) < 3 then
    raise exception 'A reason of at least 3 characters is required';
  end if;

  select l.* into v_lease
  from public.rentals_leases l
  where l.id = p_lease_id
    and l.organization_id = p_organization_id
  for update;

  if not found then
    raise exception 'Lease not found in this workspace';
  end if;
  if v_lease.status not in ('draft','active') then
    raise exception 'Billing can only be changed for draft or active leases';
  end if;

  v_before := jsonb_build_object(
    'billing_paused_at', v_lease.billing_paused_at,
    'billing_paused_by', v_lease.billing_paused_by,
    'billing_pause_reason', v_lease.billing_pause_reason,
    'status', v_lease.status
  );

  if p_paused then
    if v_lease.billing_paused_at is not null then
      raise exception 'Billing is already paused for this lease';
    end if;
    update public.rentals_leases
      set billing_paused_at = now(),
          billing_paused_by = v_actor,
          billing_pause_reason = v_reason,
          updated_at = now()
      where id = p_lease_id and organization_id = p_organization_id
      returning * into v_lease;
  else
    if v_lease.billing_paused_at is null then
      raise exception 'Billing is not paused for this lease';
    end if;
    update public.rentals_leases
      set billing_paused_at = null,
          billing_paused_by = null,
          billing_pause_reason = null,
          updated_at = now()
      where id = p_lease_id and organization_id = p_organization_id
      returning * into v_lease;
  end if;

  v_after := jsonb_build_object(
    'billing_paused_at', v_lease.billing_paused_at,
    'billing_paused_by', v_lease.billing_paused_by,
    'billing_pause_reason', v_lease.billing_pause_reason,
    'status', v_lease.status
  );

  insert into public.rentals_audit_log (
    organization_id, actor_id, action, entity_type, entity_id, reason, before_data, after_data
  ) values (
    p_organization_id, v_actor,
    case when p_paused then 'lease_billing_paused' else 'lease_billing_resumed' end,
    'lease', p_lease_id, v_reason, v_before, v_after
  );

  return query select v_lease.id, v_lease.billing_paused_at, v_lease.billing_pause_reason;
end;
$$;

revoke all on function public.rentals_set_billing_paused(uuid, uuid, boolean, text) from public, anon;
grant execute on function public.rentals_set_billing_paused(uuid, uuid, boolean, text) to authenticated;

comment on function public.rentals_set_billing_paused(uuid, uuid, boolean, text)
is 'Pauses or resumes future billing for a lease with a mandatory reason and audit event; does not modify existing charges or payments.';
