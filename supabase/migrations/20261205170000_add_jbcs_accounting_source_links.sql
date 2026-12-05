-- Idempotency map between operational JBCS records and their ledger entries.
-- Deliberately does not post or alter any existing financial records.
create table if not exists public.accounting_journal_sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.business_workspaces(id) on delete restrict,
  journal_entry_id uuid not null references public.accounting_journal_entries(id) on delete restrict,
  source_table text not null check (source_table in (
    'invoices',
    'payments',
    'expenses',
    'supplier_payments',
    'business_loans',
    'owner_income_entries',
    'owner_commission_payments',
    'sales_receipts',
    'business_obligations',
    'business_obligation_payments'
  )),
  source_id uuid not null,
  source_reference text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint accounting_journal_sources_once_per_source unique (workspace_id, source_table, source_id),
  constraint accounting_journal_sources_once_per_entry unique (workspace_id, journal_entry_id)
);

create index if not exists accounting_journal_sources_workspace_created_idx
  on public.accounting_journal_sources (workspace_id, created_at desc);

alter table public.accounting_journal_sources enable row level security;
revoke all on public.accounting_journal_sources from anon, authenticated;
grant all on public.accounting_journal_sources to service_role;

create or replace function public.assert_accounting_journal_source_workspace()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  entry_workspace uuid;
begin
  select workspace_id into entry_workspace
  from public.accounting_journal_entries
  where id = new.journal_entry_id;

  if entry_workspace is null or entry_workspace <> new.workspace_id then
    raise exception 'Journal source and journal entry must belong to the same workspace';
  end if;

  return new;
end;
$$;

drop trigger if exists accounting_journal_sources_workspace_guard on public.accounting_journal_sources;
create trigger accounting_journal_sources_workspace_guard
before insert or update of workspace_id, journal_entry_id
on public.accounting_journal_sources
for each row execute function public.assert_accounting_journal_source_workspace();