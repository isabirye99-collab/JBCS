insert into public.accounting_accounts
  (workspace_id,account_code,account_name,account_type,normal_balance,currency,is_system,is_active,description)
select w.id, x.account_code, x.account_name, x.account_type, x.normal_balance, 'UGX', true, true, x.description
from public.business_workspaces w
cross join (values
  ('1020','Mobile Money Wallet','asset','debit','Cash-equivalent account for mobile money receipts and payments'),
  ('2200','Tax Payable','liability','credit','Tax collected on taxable sales and receipts')
) as x(account_code,account_name,account_type,normal_balance,description)
where w.slug='jbcs'
on conflict (workspace_id,account_code) do nothing;

create or replace function public.post_jbcs_payment_to_ledger(
  p_workspace_id uuid,p_payment_id uuid,p_user_id uuid
) returns jsonb language plpgsql security definer set search_path=public as $$
declare pay public.payments%rowtype; inv public.invoices%rowtype; existing_source public.accounting_journal_sources%rowtype;
  cash_id uuid; ar_id uuid; entry_id uuid; entry_no text;
begin
  select * into pay from public.payments where id=p_payment_id and workspace_id=p_workspace_id for update;
  if not found then raise exception 'Payment not found in this workspace'; end if;
  if pay.invoice_id is null then raise exception 'Payment is not linked to an invoice'; end if;
  if pay.amount<=0 then raise exception 'Payment amount must be positive'; end if;
  select * into existing_source from public.accounting_journal_sources where workspace_id=p_workspace_id and source_table='payments' and source_id=p_payment_id;
  if found then return jsonb_build_object('journal_entry_id',existing_source.journal_entry_id,'already_posted',true); end if;
  select * into inv from public.invoices where id=pay.invoice_id and workspace_id=p_workspace_id;
  if not found then raise exception 'Linked invoice was not found in this workspace'; end if;
  if not exists(select 1 from public.accounting_journal_sources where workspace_id=p_workspace_id and source_table='invoices' and source_id=inv.id) then
    raise exception 'Post the linked invoice first so the payment can reduce Accounts Receivable';
  end if;
  if pay.method='cash' then
    select id into cash_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code='1000' and is_active and currency=pay.currency;
  elsif pay.method='bank_transfer' then
    select id into cash_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code='1010' and is_active and currency=pay.currency;
  elsif pay.method='mobile_money' then
    select id into cash_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code='1020' and is_active and currency=pay.currency;
  else
    raise exception 'Configure a specific cash/bank account mapping for payment method % before posting',pay.method;
  end if;
  select id into ar_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code='1100' and is_active and currency=pay.currency;
  if cash_id is null or ar_id is null then raise exception 'Required active payment and Accounts Receivable accounts were not found for this currency'; end if;
  entry_no:='AUTO-PAY-'||upper(substr(replace(p_payment_id::text,'-',''),1,16));
  insert into public.accounting_journal_entries(workspace_id,entry_number,entry_date,currency,description,source_type,status,created_by)
    values(p_workspace_id,entry_no,pay.payment_date,pay.currency,'Payment receipt '||coalesce(pay.receipt_number,pay.payment_reference,p_payment_id::text),'system','draft',p_user_id) returning id into entry_id;
  insert into public.accounting_journal_lines(workspace_id,journal_entry_id,account_id,description,debit,credit)
    values(p_workspace_id,entry_id,cash_id,'Customer payment received',pay.amount,0),(p_workspace_id,entry_id,ar_id,'Reduce accounts receivable',0,pay.amount);
  update public.accounting_journal_entries set status='posted',posted_at=now(),posted_by=p_user_id,updated_at=now() where id=entry_id and workspace_id=p_workspace_id;
  insert into public.accounting_journal_sources(workspace_id,journal_entry_id,source_table,source_id,source_reference,created_by)
    values(p_workspace_id,entry_id,'payments',p_payment_id,coalesce(pay.receipt_number,pay.payment_reference),p_user_id);
  return jsonb_build_object('journal_entry_id',entry_id,'already_posted',false,'entry_number',entry_no);
end; $$;

create or replace function public.post_jbcs_other_source_to_ledger(
  p_workspace_id uuid,p_source_table text,p_source_id uuid,p_user_id uuid,
  p_debit_account_code text,p_credit_account_code text
) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_amount numeric:=0; v_tax numeric:=0; v_subtotal numeric:=0; v_principal numeric:=0; v_interest numeric:=0;
  v_date date; v_currency char(3); v_description text; v_reference text; v_status text; v_linked_expense uuid;
  v_debit_id uuid; v_credit_id uuid; v_tax_id uuid; v_interest_id uuid; v_entry_id uuid; v_entry_no text;
  v_existing public.accounting_journal_sources%rowtype;
begin
  if p_source_table not in ('expenses','supplier_payments','business_loans','business_loan_installments','owner_income_entries','owner_commission_payments','sales_receipts','business_obligations','business_obligation_payments') then raise exception 'Unsupported accounting source type'; end if;
  select * into v_existing from public.accounting_journal_sources where workspace_id=p_workspace_id and source_table=p_source_table and source_id=p_source_id;
  if found then return jsonb_build_object('journal_entry_id',v_existing.journal_entry_id,'already_posted',true); end if;
  case p_source_table
    when 'expenses' then select amount,expense_date,currency,description,category into v_amount,v_date,v_currency,v_description,v_reference from public.expenses where id=p_source_id and workspace_id=p_workspace_id;
    when 'supplier_payments' then
      select amount,payment_date,currency,'Supplier payment',coalesce(payment_reference,id::text),expense_id into v_amount,v_date,v_currency,v_description,v_reference,v_linked_expense from public.supplier_payments where id=p_source_id and workspace_id=p_workspace_id;
      if v_linked_expense is not null and not exists(select 1 from public.accounting_journal_sources where workspace_id=p_workspace_id and source_table='expenses' and source_id=v_linked_expense) then raise exception 'Post the linked expense first before posting its supplier payment'; end if;
      if v_linked_expense is not null and p_debit_account_code<>'2000' then raise exception 'This supplier payment is linked to a posted expense; debit Accounts Payable (2000) to avoid counting the expense twice'; end if;
    when 'business_loans' then select original_principal,start_date,currency,'Loan received: '||loan_name,lender_name into v_amount,v_date,v_currency,v_description,v_reference from public.business_loans where id=p_source_id and workspace_id=p_workspace_id;
    when 'business_loan_installments' then
      select i.amount_paid,coalesce(i.paid_date,i.due_date),l.currency,'Loan installment '||i.installment_number||' — '||l.loan_name,coalesce(i.payment_reference,l.lender_name) into v_amount,v_date,v_currency,v_description,v_reference
      from public.business_loan_installments i join public.business_loans l on l.id=i.loan_id and l.workspace_id=i.workspace_id where i.id=p_source_id and i.workspace_id=p_workspace_id;
      if coalesce(v_amount,0)<=0 then raise exception 'Only installments with an actual amount paid can be posted'; end if;
    when 'owner_income_entries' then select amount_received,earned_date,currency,description,recipient,status into v_amount,v_date,v_currency,v_description,v_reference,v_status from public.owner_income_entries where id=p_source_id and workspace_id=p_workspace_id;
      if coalesce(v_amount,0)<=0 then raise exception 'This owner-income record has no amount received to post'; end if;
    when 'owner_commission_payments' then select amount,payment_date,currency,'Owner commission payment',coalesce(payment_reference,id::text) into v_amount,v_date,v_currency,v_description,v_reference from public.owner_commission_payments where id=p_source_id and workspace_id=p_workspace_id;
    when 'sales_receipts' then select total,subtotal,tax_amount,sale_date,currency,'Sales receipt '||receipt_number,receipt_number into v_amount,v_subtotal,v_tax,v_date,v_currency,v_description,v_reference from public.sales_receipts where id=p_source_id and workspace_id=p_workspace_id;
      if round(coalesce(v_amount,0),2)<>round(coalesce(v_subtotal,0)+coalesce(v_tax,0),2) then raise exception 'Sales receipt total does not reconcile with subtotal and tax'; end if;
    when 'business_obligations' then select original_amount,received_or_incurred_date,currency,description,coalesce(reference_number,lender_name),source_expense_id into v_amount,v_date,v_currency,v_description,v_reference,v_linked_expense from public.business_obligations where id=p_source_id and workspace_id=p_workspace_id;
      if v_linked_expense is not null then raise exception 'This obligation is linked to an expense. Review the linked expense first to avoid duplicating the same cost'; end if;
    when 'business_obligation_payments' then select amount,principal_amount,interest_amount,payment_date,currency,'Obligation payment',coalesce(payment_reference,id::text) into v_amount,v_principal,v_interest,v_date,v_currency,v_description,v_reference from public.business_obligation_payments where id=p_source_id and workspace_id=p_workspace_id;
      if v_principal is not null or v_interest is not null then if round(coalesce(v_principal,0)+coalesce(v_interest,0),2)<>round(coalesce(v_amount,0),2) then raise exception 'Principal and interest amounts do not reconcile with the payment total'; end if; end if;
  end case;
  if v_date is null or v_currency is null then raise exception 'Source record not found in this workspace'; end if;
  if coalesce(v_amount,0)<=0 then raise exception 'Source amount must be greater than zero'; end if;
  select id into v_debit_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code=p_debit_account_code and currency=v_currency and is_active;
  select id into v_credit_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code=p_credit_account_code and currency=v_currency and is_active;
  if v_debit_id is null or v_credit_id is null then raise exception 'Select active debit and credit accounts for the source currency'; end if;
  if v_debit_id=v_credit_id then raise exception 'Debit and credit accounts must be different'; end if;
  if p_source_table='sales_receipts' and coalesce(v_tax,0)>0 then
    select id into v_tax_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code='2200' and currency=v_currency and is_active;
    if v_tax_id is null then raise exception 'Sales receipt includes tax; configure active Tax Payable account 2200 first'; end if;
  end if;
  if p_source_table='business_obligation_payments' and v_principal is not null and v_interest is not null and coalesce(v_interest,0)>0 then
    select id into v_interest_id from public.accounting_accounts where workspace_id=p_workspace_id and account_code='5000' and currency=v_currency and is_active;
    if v_interest_id is null then raise exception 'Activate Operating Expenses account 5000 for this currency to record loan interest'; end if;
  end if;
  v_entry_no:='AUTO-'||upper(substr(replace(p_source_id::text,'-',''),1,18));
  insert into public.accounting_journal_entries(workspace_id,entry_number,entry_date,currency,description,source_type,status,created_by) values(p_workspace_id,v_entry_no,v_date,v_currency,coalesce(v_description,p_source_table),'system','draft',p_user_id) returning id into v_entry_id;
  if p_source_table='sales_receipts' and coalesce(v_tax,0)>0 then
    insert into public.accounting_journal_lines(workspace_id,journal_entry_id,account_id,description,debit,credit) values
      (p_workspace_id,v_entry_id,v_debit_id,'Receipt proceeds',v_amount,0),(p_workspace_id,v_entry_id,v_credit_id,'Sales revenue',0,v_subtotal),(p_workspace_id,v_entry_id,v_tax_id,'Tax payable',0,v_tax);
  elsif p_source_table='business_obligation_payments' and v_principal is not null and v_interest is not null and coalesce(v_interest,0)>0 then
    if coalesce(v_principal,0)>0 then
      insert into public.accounting_journal_lines(workspace_id,journal_entry_id,account_id,description,debit,credit)
      values(p_workspace_id,v_entry_id,v_debit_id,'Principal settlement',v_principal,0);
    end if;
    insert into public.accounting_journal_lines(workspace_id,journal_entry_id,account_id,description,debit,credit)
      values(p_workspace_id,v_entry_id,v_interest_id,'Interest expense',v_interest,0);
    insert into public.accounting_journal_lines(workspace_id,journal_entry_id,account_id,description,debit,credit)
      values(p_workspace_id,v_entry_id,v_credit_id,'Payment made',0,v_amount);
  else
    insert into public.accounting_journal_lines(workspace_id,journal_entry_id,account_id,description,debit,credit) values
      (p_workspace_id,v_entry_id,v_debit_id,coalesce(v_description,p_source_table),v_amount,0),(p_workspace_id,v_entry_id,v_credit_id,coalesce(v_description,p_source_table),0,v_amount);
  end if;
  update public.accounting_journal_entries set status='posted',posted_at=now(),posted_by=p_user_id,updated_at=now() where id=v_entry_id and workspace_id=p_workspace_id;
  insert into public.accounting_journal_sources(workspace_id,journal_entry_id,source_table,source_id,source_reference,created_by) values(p_workspace_id,v_entry_id,p_source_table,p_source_id,v_reference,p_user_id);
  return jsonb_build_object('journal_entry_id',v_entry_id,'already_posted',false,'entry_number',v_entry_no);
end; $$;
revoke all on function public.post_jbcs_other_source_to_ledger(uuid,text,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.post_jbcs_other_source_to_ledger(uuid,text,uuid,uuid,text,text) to service_role;