create or replace function public.assert_jbcs_source_payment_prerequisites()
returns trigger
language plpgsql
set search_path=public
as $$
declare
  v_loan_id uuid;
  v_obligation_id uuid;
  v_expense_id uuid;
  v_expense_entry_id uuid;
  v_expense_amount numeric;
  v_payment_amount numeric;
begin
  if new.source_table='business_loan_installments' then
    select loan_id into v_loan_id from public.business_loan_installments
      where id=new.source_id and workspace_id=new.workspace_id;
    if v_loan_id is null or not exists(
      select 1 from public.accounting_journal_sources
      where workspace_id=new.workspace_id and source_table='business_loans' and source_id=v_loan_id
    ) then
      raise exception 'Post the original loan receipt before posting its installment';
    end if;
  elsif new.source_table='business_obligation_payments' then
    select obligation_id,amount into v_obligation_id,v_payment_amount
      from public.business_obligation_payments where id=new.source_id and workspace_id=new.workspace_id;
    if v_obligation_id is null then raise exception 'Money-owed payment is not linked to an obligation'; end if;
    select source_expense_id into v_expense_id from public.business_obligations
      where id=v_obligation_id and workspace_id=new.workspace_id;
    if v_expense_id is null then
      if not exists(select 1 from public.accounting_journal_sources
        where workspace_id=new.workspace_id and source_table='business_obligations' and source_id=v_obligation_id) then
        raise exception 'Post the original obligation before posting its payment';
      end if;
    else
      select amount into v_expense_amount from public.expenses where id=v_expense_id and workspace_id=new.workspace_id;
      select journal_entry_id into v_expense_entry_id from public.accounting_journal_sources
        where workspace_id=new.workspace_id and source_table='expenses' and source_id=v_expense_id;
      if v_expense_entry_id is null then raise exception 'Post the linked expense before posting this obligation payment'; end if;
      if not exists(select 1 from public.accounting_journal_lines l
        join public.accounting_accounts a on a.id=l.account_id and a.workspace_id=l.workspace_id
        where l.workspace_id=new.workspace_id and l.journal_entry_id=v_expense_entry_id
          and a.account_code='2000' and l.credit >= coalesce(v_expense_amount,0)) then
        raise exception 'The linked expense must be posted to Accounts Payable (2000) before this payment can be posted';
      end if;
      if not exists(select 1 from public.accounting_journal_lines l
        join public.accounting_accounts a on a.id=l.account_id and a.workspace_id=l.workspace_id
        where l.workspace_id=new.workspace_id and l.journal_entry_id=new.journal_entry_id
          and a.account_code='2000' and l.debit >= coalesce(v_payment_amount,0)) then
        raise exception 'This payment must debit Accounts Payable (2000) to clear the linked expense liability';
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.assert_jbcs_source_payment_prerequisites() from public,anon,authenticated;
drop trigger if exists assert_jbcs_source_payment_prerequisites on public.accounting_journal_sources;
create trigger assert_jbcs_source_payment_prerequisites
before insert on public.accounting_journal_sources
for each row execute function public.assert_jbcs_source_payment_prerequisites();