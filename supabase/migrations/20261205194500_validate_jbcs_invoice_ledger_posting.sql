create or replace function public.post_jbcs_invoice_to_ledger(
  p_workspace_id uuid,p_invoice_id uuid,p_user_id uuid
) returns jsonb language plpgsql security definer set search_path=public as $$
declare inv public.invoices%rowtype; existing_source public.accounting_journal_sources%rowtype;
  ar_id uuid; revenue_id uuid; tax_id uuid; entry_id uuid; entry_no text;
begin
  select * into inv from public.invoices where id=p_invoice_id and workspace_id=p_workspace_id for update;
  if not found then raise exception 'Invoice not found in this workspace'; end if;
  if lower(coalesce(inv.status,'draft')) not in ('sent','issued','overdue','paid','partially_paid','part_paid','partially paid') then raise exception 'Only issued, sent or paid invoices can be posted'; end if;
  if inv.total<=0 or round(inv.total,2)<>round(coalesce(inv.subtotal,0)+coalesce(inv.tax_amount,0),2) then
    raise exception 'Invoice total does not reconcile with subtotal and tax';
  end if;
  select * into existing_source from public.accounting_journal_sources where workspace_id=p_workspace_id and source_table='invoices' and source_id=p_invoice_id;
  if found then return jsonb_build_object('journal_entry_id',existing_source.journal_entry_id,'already_posted',true); end if;
  select id into ar_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code='1100' and is_active and currency=inv.currency;
  select id into revenue_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code='4000' and is_active and currency=inv.currency;
  if ar_id is null or revenue_id is null then raise exception 'Activate Accounts Receivable (1100) and Consulting Revenue (4000) for this currency first'; end if;
  if coalesce(inv.tax_amount,0)>0 then
    select id into tax_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code='2200' and is_active and currency=inv.currency;
    if tax_id is null then raise exception 'This invoice has tax; configure an active Tax Payable account (2200) before posting'; end if;
  end if;
  entry_no:='AUTO-INV-'||upper(substr(replace(p_invoice_id::text,'-',''),1,16));
  insert into public.accounting_journal_entries(workspace_id,entry_number,entry_date,currency,description,source_type,status,created_by)
    values(p_workspace_id,entry_no,inv.issue_date,inv.currency,'Invoice '||inv.invoice_number,'system','draft',p_user_id) returning id into entry_id;
  insert into public.accounting_journal_lines(workspace_id,journal_entry_id,account_id,description,debit,credit)
    values(p_workspace_id,entry_id,ar_id,'Accounts receivable — '||inv.invoice_number,inv.total,0),
          (p_workspace_id,entry_id,revenue_id,'Invoice revenue — '||inv.invoice_number,0,inv.subtotal);
  if coalesce(inv.tax_amount,0)>0 then
    insert into public.accounting_journal_lines(workspace_id,journal_entry_id,account_id,description,debit,credit)
      values(p_workspace_id,entry_id,tax_id,'Tax payable — '||inv.invoice_number,0,inv.tax_amount);
  end if;
  update public.accounting_journal_entries set status='posted',posted_at=now(),posted_by=p_user_id,updated_at=now() where id=entry_id and workspace_id=p_workspace_id;
  insert into public.accounting_journal_sources(workspace_id,journal_entry_id,source_table,source_id,source_reference,created_by)
    values(p_workspace_id,entry_id,'invoices',p_invoice_id,inv.invoice_number,p_user_id);
  return jsonb_build_object('journal_entry_id',entry_id,'already_posted',false,'entry_number',entry_no);
end; $$;
revoke all on function public.post_jbcs_invoice_to_ledger(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.post_jbcs_invoice_to_ledger(uuid,uuid,uuid) to service_role;