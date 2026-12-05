-- JBCS general-ledger foundation. Additive only: existing finance records are untouched.
create table if not exists public.accounting_accounts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.business_workspaces(id) on delete restrict,
  account_code text not null,
  account_name text not null,
  account_type text not null check (account_type in ('asset','liability','equity','income','expense')),
  normal_balance text not null check (normal_balance in ('debit','credit')),
  currency char(3) not null default 'UGX',
  is_system boolean not null default false,
  is_active boolean not null default true,
  description text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, account_code),
  check (account_code ~ '^[A-Za-z0-9._-]{1,24}$'),
  check (currency ~ '^[A-Z]{3}$')
);

create table if not exists public.accounting_journal_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.business_workspaces(id) on delete restrict,
  entry_number text not null,
  entry_date date not null default current_date,
  currency char(3) not null default 'UGX',
  description text not null,
  source_type text not null default 'manual' check (source_type in ('manual','opening_balance','adjustment','system')),
  status text not null default 'draft' check (status in ('draft','posted','void')),
  posted_at timestamptz,
  posted_by uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, entry_number),
  check (currency ~ '^[A-Z]{3}$'),
  check ((status = 'posted' and posted_at is not null) or status <> 'posted')
);

create table if not exists public.accounting_journal_lines (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.business_workspaces(id) on delete restrict,
  journal_entry_id uuid not null references public.accounting_journal_entries(id) on delete restrict,
  account_id uuid not null references public.accounting_accounts(id) on delete restrict,
  description text,
  debit numeric(18,2) not null default 0 check (debit >= 0),
  credit numeric(18,2) not null default 0 check (credit >= 0),
  created_at timestamptz not null default now(),
  check ((debit > 0 and credit = 0) or (credit > 0 and debit = 0))
);

create index if not exists accounting_accounts_workspace_type_idx on public.accounting_accounts(workspace_id, account_type, is_active);
create index if not exists accounting_journal_entries_workspace_date_idx on public.accounting_journal_entries(workspace_id, entry_date, status);
create index if not exists accounting_journal_lines_entry_idx on public.accounting_journal_lines(workspace_id, journal_entry_id);
create index if not exists accounting_journal_lines_account_idx on public.accounting_journal_lines(workspace_id, account_id);

-- Ensure journal lines cannot reference another workspace's entry or account.
create or replace function public.validate_jbcs_journal_line_workspace()
returns trigger language plpgsql security definer set search_path = public as $$
declare entry_workspace uuid; account_workspace uuid;
begin
  select workspace_id into entry_workspace from public.accounting_journal_entries where id = new.journal_entry_id;
  select workspace_id into account_workspace from public.accounting_accounts where id = new.account_id;
  if entry_workspace is null or account_workspace is null or entry_workspace <> new.workspace_id or account_workspace <> new.workspace_id then
    raise exception 'Journal entry and account must belong to the same workspace';
  end if;
  if exists (select 1 from public.accounting_journal_entries e where e.id = new.journal_entry_id and e.status <> 'draft') then
    raise exception 'Only draft journal entries can be edited';
  end if;
  return new;
end;
$$;
drop trigger if exists validate_jbcs_journal_line_workspace on public.accounting_journal_lines;
create trigger validate_jbcs_journal_line_workspace
before insert or update on public.accounting_journal_lines
for each row execute function public.validate_jbcs_journal_line_workspace();

-- Posted entries must balance. This is deferred so a complete multi-line entry can be saved in one transaction.
create or replace function public.assert_jbcs_posted_journal_balanced()
returns trigger language plpgsql security definer set search_path = public as $$
declare entry_id uuid; entry_status text; debit_total numeric(18,2); credit_total numeric(18,2); line_count integer;
begin
  entry_id := coalesce(new.journal_entry_id, new.id, old.journal_entry_id, old.id);
  select status into entry_status from public.accounting_journal_entries where id = entry_id;
  if entry_status = 'posted' then
    select coalesce(sum(debit),0), coalesce(sum(credit),0), count(*)
      into debit_total, credit_total, line_count
      from public.accounting_journal_lines where journal_entry_id = entry_id;
    if line_count < 2 or debit_total <> credit_total then
      raise exception 'A posted journal entry must have at least two lines and equal debit and credit totals';
    end if;
  end if;
  return null;
end;
$$;
drop trigger if exists assert_jbcs_journal_balanced_after_line on public.accounting_journal_lines;
create constraint trigger assert_jbcs_journal_balanced_after_line
after insert or update or delete on public.accounting_journal_lines
deferrable initially deferred for each row execute function public.assert_jbcs_posted_journal_balanced();

alter table public.accounting_accounts enable row level security;
alter table public.accounting_journal_entries enable row level security;
alter table public.accounting_journal_lines enable row level security;
revoke all on public.accounting_accounts, public.accounting_journal_entries, public.accounting_journal_lines from anon, authenticated;
grant all on public.accounting_accounts, public.accounting_journal_entries, public.accounting_journal_lines to service_role;

-- Prevent changes to journal lines once their entry is posted.
create or replace function public.prevent_jbcs_posted_journal_line_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.accounting_journal_entries e where e.id = old.journal_entry_id and e.status <> 'draft') then
    raise exception 'Lines on a posted or void journal entry cannot be changed';
  end if;
  return old;
end;
$$;
drop trigger if exists prevent_jbcs_posted_journal_line_delete on public.accounting_journal_lines;
create trigger prevent_jbcs_posted_journal_line_delete
before delete on public.accounting_journal_lines
for each row execute function public.prevent_jbcs_posted_journal_line_change();

-- Validate the entry when it is changed from draft to posted.
create or replace function public.assert_jbcs_journal_entry_balanced_on_post()
returns trigger language plpgsql security definer set search_path = public as $$
declare debit_total numeric(18,2); credit_total numeric(18,2); line_count integer;
begin
  if new.status = 'posted' and old.status is distinct from 'posted' then
    select coalesce(sum(debit),0), coalesce(sum(credit),0), count(*)
      into debit_total, credit_total, line_count
      from public.accounting_journal_lines where journal_entry_id = new.id and workspace_id = new.workspace_id;
    if line_count < 2 or debit_total <> credit_total then
      raise exception 'A posted journal entry must have at least two lines and equal debit and credit totals';
    end if;
    if new.posted_at is null then
      new.posted_at := now();
    end if;
  elsif old.status = 'posted' and new.status <> 'posted' then
    raise exception 'Posted journal entries cannot be reverted or voided; use a reversing entry';
  end if;
  return new;
end;
$$;
drop trigger if exists assert_jbcs_journal_entry_balanced_on_post on public.accounting_journal_entries;
create trigger assert_jbcs_journal_entry_balanced_on_post
before update of status on public.accounting_journal_entries
for each row execute function public.assert_jbcs_journal_entry_balanced_on_post();
