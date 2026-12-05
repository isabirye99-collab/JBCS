alter table public.accounting_journal_sources
  drop constraint if exists accounting_journal_sources_source_table_check;
alter table public.accounting_journal_sources
  add constraint accounting_journal_sources_source_table_check check (source_table in (
    'invoices','payments','expenses','supplier_payments','business_loans',
    'business_loan_installments','owner_income_entries','owner_commission_payments',
    'sales_receipts','business_obligations','business_obligation_payments'
  ));

create or replace function public.post_jbcs_other_source_to_ledger(
  p_workspace_id uuid,
  p_source_table text,
  p_source_id uuid,
  p_user_id uuid,
  p_debit_account_code text,
  p_credit_account_code text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_amount numeric := 0;
  v_tax numeric := 0;
  v_subtotal numeric := 0;
  v_principal numeric := 0;
  v_interest numeric := 0;
  v_date date;
  v_currency char(3);
  v_description text;
  v_reference text;
  v_status text;
  v_linked_expense uuid;
  v_debit_id uuid;
  v_credit_id uuid;
  v_tax_id uuid;
  v_interest_id uuid;
  v_entry_id uuid;
  v_entry_no text;
  v_existing public.accounting_journal_sources%rowtype;
begin
  if p_source_table not in ('expenses','supplier_payments','business_loans','business_loan_installments',
    'owner_income_entries','owner_commission_payments','sales_receipts','business_obligations','business_obligation_payments') then
    raise exception 'Unsupported accounting source type';
  end if;

  select * into v_existing from public.accounting_journal_sources
   where workspace_id=p_workspace_id and source_table=p_source_table and source_id=p_source_id;
  if found then return jsonb_build_object('journal_entry_id',v_existing.journal_entry_id,'already_posted',true); end if;

  case p_source_table
    when 'expenses' then
      select amount, expense_date, currency, description, category
        into v_amount,v_date,v_currency,v_description,v_reference
        from public.expenses where id=p_source_id and workspace_id=p_workspace_id;
    when 'supplier_payments' then
      select amount,payment_date,currency,'Supplier payment',coalesce(payment_reference,id::text),expense_id
        into v_amount,v_date,v_currency,v_description,v_reference,v_linked_expense
        from public.supplier_payments where id=p_source_id and workspace_id=p_workspace_id;
      if v_linked_expense is not null and not exists (
        select 1 from public.accounting_journal_sources where workspace_id=p_workspace_id and source_table='expenses' and source_id=v_linked_expense
      ) then raise exception 'Post the linked expense first before posting its supplier payment'; end if;
      if v_linked_expense is not null and p_debit_account_code <> '2000' then
        raise exception 'This supplier payment is linked to a posted expense; debit Accounts Payable (2000) to avoid counting the expense twice';
      end if;
    when 'business_loans' then
      select original_principal,start_date,currency,'Loan received: '||loan_name,lender_name
        into v_amount,v_date,v_currency,v_description,v_reference
        from public.business_loans where id=p_source_id and workspace_id=p_workspace_id;
    when 'business_loan_installments' then
      select amount_paid,coalesce(paid_date,due_date),l.currency,'Loan installment '||i.installment_number||' — '||l.loan_name,coalesce(i.payment_reference,l.lender_name)
        into v_amount,v_date,v_currency,v_description,v_reference
        from public.business_loan_installments i join public.business_loans l on l.id=i.loan_id and l.workspace_id=i.workspace_id
        where i.id=p_source_id and i.workspace_id=p_workspace_id and i.loan_id is not null;
      if coalesce(v_amount,0)<=0 then raise exception 'Only installments with an actual amount paid can be posted'; end if;
    when 'owner_income_entries' then
      select amount_received,earned_date,currency,description,recipient,status
        into v_amount,v_date,v_currency,v_description,v_reference,v_status
        from public.owner_income_entries where id=p_source_id and workspace_id=p_workspace_id;
      if coalesce(v_amount,0)<=0 then raise exception 'This owner income entry has no amount received to post'; end if;
    when 'owner_commission_payments' then
      select amount,payment_date,currency,'Owner commission payment',coalesce(payment_reference,id::text)
        into v_amount,v_date,v_currency,v_description,v_reference
        from public.owner_commission_payments where id=p_source_id and workspace_id=p_workspace_id;
    when 'sales_receipts' then
      select total,subtotal,tax_amount,sale_date,currency,'Sales receipt '||receipt_number,receipt_number
        into v_amount,v_subtotal,v_tax,v_date,v_currency,v_description,v_reference
        from public.sales_receipts where id=p_source_id and workspace_id=p_workspace_id;
      if round(coalesce(v_amount,0),2)<>round(coalesce(v_subtotal,0)+coalesce(v_tax,0),2) then
        raise exception 'Sales receipt total does not reconcile with subtotal and tax';
      end if;
    when 'business_obligations' then
      select original_amount,received_or_incurred_date,currency,description,coalesce(reference_number,lender_name),source_expense_id
        into v_amount,v_date,v_currency,v_description,v_reference,v_linked_expense
        from public.business_obligations where id=p_source_id and workspace_id=p_workspace_id;
      if v_linked_expense is not null then
        raise exception 'This obligation is linked to an expense. Review the linked expense first to avoid duplicating the same cost';
      end if;
    when 'business_obligation_payments' then
      select amount,principal_amount,interest_amount,payment_date,currency,'Obligation payment',coalesce(payment_reference,id::text)
        into v_amount,v_principal,v_interest,v_date,v_currency,v_description,v_reference
        from public.business_obligation_payments where id=p_source_id and workspace_id=p_workspace_id;
      if v_principal is not null or v_interest is not null then
        if round(coalesce(v_principal,0)+coalesce(v_interest,0),2)<>round(coalesce(v_amount,0),2) then
          raise exception 'Principal and interest amounts do not reconcile with the payment total';
        end if;
      end if;
  end case;

  if v_date is null or v_currency is null then raise exception 'Source record not found in this workspace'; end if;
  if coalesce(v_amount,0)<=0 then raise exception 'Source amount must be greater than zero'; end if;

  select id into v_debit_id from public.accounting_accounts
    where workspace_id=p_workspace_id and account_code=p_debit_account_code and currency=v_currency and is_active;
  select id into v_credit_id from public.accounting_accounts
    where workspace_id=p_workspace_id and account_code=p_credit_account_code and currency=v_currency and is_active;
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

  v_entry_no := 'AUTO-'||upper(substr(replace(p_source_id::text,'-',''),1,18));
  insert into public.accounting_journal_entries(workspace_id,entry_number,entry_date,currency,description,source_type,status,created_by)
    values(p_workspace_id,v_entry_no,v_date,v_currency,coalesce(v_description,p_source_table), 'system','draft',p_user_id)
    returning id into v_entry_id;

  if p_source_table='sales_receipts' and coalesce(v_tax,0)>0 then
    insert into public.accounting_journal_lines(workspace_id,journal_entry_id,account_id,description,debit,credit)
      values(p_workspace_id,v_entry_id,v_debit_id,'Receipt proceeds',v_amount,0),
            (p_workspace_id,v_entry_id,v_credit_id,'Sales revenue',0,v_subtotal),
            (p_workspace_id,v_entry_id,v_tax_id,'Tax payable',0,v_tax);
  elsif p_source_table='business_obligation_payments' and v_principal is not null and v_interest is not null and coalesce(v_interest,0)>0 then
    insert into public.accounting_journal_lines(workspace_id,journal_entry_id,account_id,description,debit,credit)
      values(p_workspace_id,v_entry_id,v_debit_id,'Principal settlement',coalesce(v_principal,0),0),
            (p_workspace_id,v_entry_id,v_interest_id,'Interest expense',coalesce(v_interest,0),0),
            (p_workspace_id,v_entry_id,v_credit_id,'Payment made',0,v_amount);
  else
    insert into public.accounting_journal_lines(workspace_id,journal_entry_id,account_id,description,debit,credit)
      values(p_workspace_id,v_entry_id,v_debit_id,coalesce(v_description,p_source_table),v_amount,0),
            (p_workspace_id,v_entry_id,v_credit_id,coalesce(v_description,p_source_table),0,v_amount);
  end if;

  update public.accounting_journal_entries set status='posted',posted_at=now(),posted_by=p_user_id,updated_at=now()
    where id=v_entry_id and workspace_id=p_workspace_id;
  insert into public.accounting_journal_sources(workspace_id,journal_entry_id,source_table,source_id,source_reference,created_by)
    values(p_workspace_id,v_entry_id,p_source_table,p_source_id,v_reference,p_user_id);
  return jsonb_build_object('journal_entry_id',v_entry_id,'already_posted',false,'entry_number',v_entry_no);
end;
$$;
revoke all on function public.post_jbcs_other_source_to_ledger(uuid,text,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.post_jbcs_other_source_to_ledger(uuid,text,uuid,uuid,text,text) to service_role;