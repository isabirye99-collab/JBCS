-- Explicit, idempotent ledger posting for one reviewed invoice or payment.
-- These functions do not backfill existing records automatically.
create or replace function public.post_jbcs_invoice_to_ledger(
  p_workspace_id uuid,
  p_invoice_id uuid,
  p_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  inv public.invoices%rowtype;
  existing_source public.accounting_journal_sources%rowtype;
  ar_id uuid;
  revenue_id uuid;
  tax_id uuid;
  entry_id uuid;
  entry_no text;
begin
  select * into inv from public.invoices
   where id = p_invoice_id and workspace_id = p_workspace_id
   for update;
  if not found then raise exception 'Invoice not found in this workspace'; end if;
  if inv.status not in ('sent','paid') then raise exception 'Only sent or paid invoices can be posted'; end if;
  if inv.total <= 0 or round(inv.total,2) <> round(coalesce(inv.subtotal,0)+coalesce(inv.tax_amount,0),2) then raise exception 'Invoice total does not reconcile with subtotal and tax'; end if;

  select * into existing_source from public.accounting_journal_sources
   where workspace_id = p_workspace_id and source_table = 'invoices' and source_id = p_invoice_id;
  if found then return jsonb_build_object('journal_entry_id', existing_source.journal_entry_id, 'already_posted', true); end if;

  select id into ar_id from public.accounting_accounts
   where workspace_id = p_workspace_id and account_code = '1100' and is_active and currency = inv.currency;
  select id into revenue_id from public.accounting_accounts
   where workspace_id = p_workspace_id and account_code = '4000' and is_active and currency = inv.currency;
  if ar_id is null or revenue_id is null then raise exception 'Activate Accounts Receivable (1100) and Consulting Revenue (4000) for this currency first'; end if;

  if coalesce(inv.tax_amount,0) > 0 then
    select id into tax_id from public.accounting_accounts
     where workspace_id = p_workspace_id and account_code = '2200' and is_active and currency = inv.currency;
    if tax_id is null then raise exception 'This invoice has tax; configure an active Tax Payable account (2200) before posting'; end if;
  end if;

  entry_no := 'AUTO-INV-' || upper(substr(replace(p_invoice_id::text,'-',''),1,16));
  insert into public.accounting_journal_entries
    (workspace_id,entry_number,entry_date,currency,description,source_type,status,created_by,posted_by,posted_at)
  values
    (p_workspace_id,entry_no,inv.issue_date,inv.currency,'Invoice '||inv.invoice_number,'system','draft',p_user_id,p_user_id,null)
  returning id into entry_id;

  insert into public.accounting_journal_lines
    (workspace_id,journal_entry_id,account_id,description,debit,credit)
  values
    (p_workspace_id,entry_id,ar_id,'Accounts receivable — '||inv.invoice_number,inv.total,0),
    (p_workspace_id,entry_id,revenue_id,'Invoice revenue — '||inv.invoice_number,0,inv.subtotal);

  if coalesce(inv.tax_amount,0) > 0 then
    insert into public.accounting_journal_lines
      (workspace_id,journal_entry_id,account_id,description,debit,credit)
    values (p_workspace_id,entry_id,tax_id,'Tax payable — '||inv.invoice_number,0,inv.tax_amount);
  end if;

  update public.accounting_journal_entries
    set status='posted',posted_at=now(),posted_by=p_user_id,updated_at=now()
    where id=entry_id and workspace_id=p_workspace_id;

  insert into public.accounting_journal_sources
    (workspace_id,journal_entry_id,source_table,source_id,source_reference,created_by)
  values (p_workspace_id,entry_id,'invoices',p_invoice_id,inv.invoice_number,p_user_id);

  return jsonb_build_object('journal_entry_id',entry_id,'already_posted',false,'entry_number',entry_no);
end;
$$;

create or replace function public.post_jbcs_payment_to_ledger(
  p_workspace_id uuid,
  p_payment_id uuid,
  p_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  pay public.payments%rowtype;
  inv public.invoices%rowtype;
  existing_source public.accounting_journal_sources%rowtype;
  cash_id uuid;
  ar_id uuid;
  entry_id uuid;
  entry_no text;
begin
  select * into pay from public.payments
   where id = p_payment_id and workspace_id = p_workspace_id
   for update;
  if not found then raise exception 'Payment not found in this workspace'; end if;
  if pay.invoice_id is null then raise exception 'Payment is not linked to an invoice'; end if;
  if pay.amount <= 0 then raise exception 'Payment amount must be positive'; end if;

  select * into existing_source from public.accounting_journal_sources
   where workspace_id = p_workspace_id and source_table = 'payments' and source_id = p_payment_id;
  if found then return jsonb_build_object('journal_entry_id', existing_source.journal_entry_id, 'already_posted', true); end if;

  select * into inv from public.invoices
   where id = pay.invoice_id and workspace_id = p_workspace_id;
  if not found then raise exception 'Linked invoice was not found in this workspace'; end if;
  if not exists (select 1 from public.accounting_journal_sources
    where workspace_id=p_workspace_id and source_table='invoices' and source_id=inv.id) then
    raise exception 'Post the linked invoice first so the payment can reduce Accounts Receivable';
  end if;

  if pay.method = 'cash' then
    select id into cash_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code='1000' and is_active and currency=pay.currency;
  elsif pay.method = 'bank_transfer' then
    select id into cash_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code='1010' and is_active and currency=pay.currency;
  elsif pay.method = 'mobile_money' then
    select id into cash_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code='1299' and is_active and currency=pay.currency;
  else
    raise exception 'Configure a specific cash/bank account mapping for payment method % before posting', pay.method;
  end if;
  select id into ar_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code='1100' and is_active and currency=pay.currency;
  if cash_id is null or ar_id is null then raise exception 'Required active payment and Accounts Receivable accounts were not found for this currency'; end if;

  entry_no := 'AUTO-PAY-' || upper(substr(replace(p_payment_id::text,'-',''),1,16));
  insert into public.accounting_journal_entries
    (workspace_id,entry_number,entry_date,currency,description,source_type,status,created_by,posted_by,posted_at)
  values
    (p_workspace_id,entry_no,pay.payment_date,pay.currency,'Payment receipt '||coalesce(pay.receipt_number,pay.payment_reference,p_payment_id::text),'system','draft',p_user_id,p_user_id,null)
  returning id into entry_id;

  insert into public.accounting_journal_lines
    (workspace_id,journal_entry_id,account_id,description,debit,credit)
  values
    (p_workspace_id,entry_id,cash_id,'Customer payment received',pay.amount,0),
    (p_workspace_id,entry_id,ar_id,'Reduce accounts receivable',0,pay.amount);

  update public.accounting_journal_entries
    set status='posted',posted_at=now(),posted_by=p_user_id,updated_at=now()
    where id=entry_id and workspace_id=p_workspace_id;

  insert into public.accounting_journal_sources
    (workspace_id,journal_entry_id,source_table,source_id,source_reference,created_by)
  values (p_workspace_id,entry_id,'payments',p_payment_id,coalesce(pay.receipt_number,pay.payment_reference),p_user_id);

  return jsonb_build_object('journal_entry_id',entry_id,'already_posted',false,'entry_number',entry_no);
end;
$$;

revoke all on function public.post_jbcs_invoice_to_ledger(uuid,uuid,uuid) from public, anon, authenticated;
revoke all on function public.post_jbcs_payment_to_ledger(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.post_jbcs_invoice_to_ledger(uuid,uuid,uuid) to service_role;
grant execute on function public.post_jbcs_payment_to_ledger(uuid,uuid,uuid) to service_role;