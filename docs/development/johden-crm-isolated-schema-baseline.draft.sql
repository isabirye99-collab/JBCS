-- Johden CRM isolated schema for the shared JBCS Supabase project.
-- STATUS: core baseline only; do not apply until the remaining CRM tables,
-- functions, and security policies have been ported and reviewed.
-- Before applying remotely, add "crm" to the project's API exposed schemas.
-- This migration intentionally does not create a global auth.users trigger:
-- only staff explicitly granted CRM access should receive a CRM profile.
create schema if not exists crm;
create extension if not exists pgcrypto;

create type crm.app_role as enum ('super_admin','admin','manager','salesperson','short_courses_coordinator','marketing','finance','viewer');
create type crm.lead_status as enum ('new','contacted','qualified','unqualified','converted','lost');
create type crm.opportunity_status as enum ('open','won','lost');
create type crm.task_status as enum ('pending','in_progress','completed','cancelled');
create type crm.activity_type as enum ('call','email','whatsapp','meeting','note','proposal','other');

create table crm.profiles (id uuid primary key references auth.users(id) on delete cascade, full_name text not null, phone text, role crm.app_role not null default 'viewer', avatar_url text, module_permissions text[], must_change_password boolean not null default false, is_active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table crm.organizations (id uuid primary key default gen_random_uuid(), name text not null, industry text, phone text, email text, website text, address text, city text, country text default 'Uganda', notes text, assigned_to uuid references crm.profiles(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table crm.contacts (id uuid primary key default gen_random_uuid(), organization_id uuid references crm.organizations(id) on delete set null, first_name text not null, last_name text, job_title text, phone text, email text, address text, city text, country text default 'Uganda', source text, assigned_to uuid references crm.profiles(id) on delete set null, notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table crm.lead_sources (id uuid primary key default gen_random_uuid(), name text not null unique, description text, created_at timestamptz not null default now());
create table crm.leads (id uuid primary key default gen_random_uuid(), organization_id uuid references crm.organizations(id) on delete set null, contact_id uuid references crm.contacts(id) on delete set null, name text not null, company_name text, phone text, email text, location text, source_id uuid references crm.lead_sources(id) on delete set null, product_service text, status crm.lead_status not null default 'new', score integer not null default 0 check (score between 0 and 100), assigned_to uuid references crm.profiles(id) on delete set null, next_follow_up_at timestamptz, notes text, converted_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table crm.pipeline_stages (id uuid primary key default gen_random_uuid(), name text not null unique, position integer not null unique, probability numeric(5,2) not null default 0 check (probability between 0 and 100), is_won boolean not null default false, is_lost boolean not null default false, created_at timestamptz not null default now());
create table crm.opportunities (id uuid primary key default gen_random_uuid(), lead_id uuid references crm.leads(id) on delete set null, organization_id uuid references crm.organizations(id) on delete set null, contact_id uuid references crm.contacts(id) on delete set null, title text not null, value numeric(14,2) not null default 0 check (value >= 0), currency text not null default 'UGX', stage_id uuid references crm.pipeline_stages(id) on delete set null, status crm.opportunity_status not null default 'open', probability numeric(5,2) not null default 0 check (probability between 0 and 100), expected_close_date date, assigned_to uuid references crm.profiles(id) on delete set null, notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table crm.activities (id uuid primary key default gen_random_uuid(), lead_id uuid references crm.leads(id) on delete cascade, opportunity_id uuid references crm.opportunities(id) on delete cascade, contact_id uuid references crm.contacts(id) on delete cascade, organization_id uuid references crm.organizations(id) on delete cascade, type crm.activity_type not null, subject text not null, description text, activity_at timestamptz not null default now(), created_by uuid references crm.profiles(id) on delete set null, created_at timestamptz not null default now());
create table crm.tasks (id uuid primary key default gen_random_uuid(), title text not null, description text, task_type crm.activity_type not null default 'other', lead_id uuid references crm.leads(id) on delete cascade, opportunity_id uuid references crm.opportunities(id) on delete cascade, contact_id uuid references crm.contacts(id) on delete cascade, organization_id uuid references crm.organizations(id) on delete cascade, assigned_to uuid references crm.profiles(id) on delete set null, due_at timestamptz, status crm.task_status not null default 'pending', completed_at timestamptz, created_by uuid references crm.profiles(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table crm.campaigns (id uuid primary key default gen_random_uuid(), name text not null, channel text, start_date date, end_date date, budget numeric(14,2) not null default 0 check (budget >= 0), currency text not null default 'UGX', notes text, created_by uuid references crm.profiles(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table crm.campaign_leads (campaign_id uuid not null references crm.campaigns(id) on delete cascade, lead_id uuid not null references crm.leads(id) on delete cascade, created_at timestamptz not null default now(), primary key (campaign_id, lead_id));
create table crm.products_services (id uuid primary key default gen_random_uuid(), name text not null, description text, category text, unit_price numeric(14,2) not null default 0 check (unit_price >= 0), currency text not null default 'UGX', is_active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table crm.documents (id uuid primary key default gen_random_uuid(), file_name text not null, storage_path text not null, mime_type text, file_size bigint, lead_id uuid references crm.leads(id) on delete cascade, opportunity_id uuid references crm.opportunities(id) on delete cascade, contact_id uuid references crm.contacts(id) on delete cascade, organization_id uuid references crm.organizations(id) on delete cascade, uploaded_by uuid references crm.profiles(id) on delete set null, created_at timestamptz not null default now());
create table crm.notes (id uuid primary key default gen_random_uuid(), content text not null, lead_id uuid references crm.leads(id) on delete cascade, opportunity_id uuid references crm.opportunities(id) on delete cascade, contact_id uuid references crm.contacts(id) on delete cascade, organization_id uuid references crm.organizations(id) on delete cascade, created_by uuid references crm.profiles(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table crm.audit_logs (id uuid primary key default gen_random_uuid(), user_id uuid references crm.profiles(id) on delete set null, action text not null, table_name text, record_id uuid, old_data jsonb, new_data jsonb, created_at timestamptz not null default now());

create index idx_contacts_org on crm.contacts(organization_id);
create index idx_leads_status on crm.leads(status);
create index idx_leads_assigned on crm.leads(assigned_to);
create index idx_leads_followup on crm.leads(next_follow_up_at);
create index idx_opportunities_stage on crm.opportunities(stage_id);
create index idx_opportunities_assigned on crm.opportunities(assigned_to);
create index idx_tasks_assigned_due on crm.tasks(assigned_to, due_at);
create index idx_activities_activity_at on crm.activities(activity_at desc);

insert into crm.pipeline_stages (name, position, probability, is_won, is_lost) values ('New',1,10,false,false),('Contacted',2,20,false,false),('Qualified',3,40,false,false),('Proposal',4,60,false,false),('Negotiation',5,80,false,false),('Won',6,100,true,false),('Lost',7,0,false,true);
insert into crm.lead_sources (name) values ('Website'),('WhatsApp'),('Phone'),('Referral'),('Social Media'),('Walk-in'),('Email'),('Other');

alter table crm.profiles enable row level security;
alter table crm.organizations enable row level security;
alter table crm.contacts enable row level security;
alter table crm.lead_sources enable row level security;
alter table crm.leads enable row level security;
alter table crm.pipeline_stages enable row level security;
alter table crm.opportunities enable row level security;
alter table crm.activities enable row level security;
alter table crm.tasks enable row level security;
alter table crm.campaigns enable row level security;
alter table crm.campaign_leads enable row level security;
alter table crm.products_services enable row level security;
alter table crm.documents enable row level security;
alter table crm.notes enable row level security;
alter table crm.audit_logs enable row level security;

create or replace function crm.is_active_crm_user() returns boolean
language sql stable security definer set search_path = crm, public
as $$ select exists (
  select 1 from crm.profiles
  where id = auth.uid() and is_active = true
); $$;

create or replace function crm.is_admin_or_manager() returns boolean
language sql stable security definer set search_path = crm, public
as $$ select exists (
  select 1 from crm.profiles
  where id = auth.uid()
    and is_active = true
    and role in ('super_admin','admin','manager')
); $$;

create or replace function crm.is_super_admin() returns boolean
language sql stable security definer set search_path = crm, public
as $$ select exists (
  select 1 from crm.profiles
  where id = auth.uid() and is_active = true and role = 'super_admin'
); $$;
create policy profiles_self_or_manager on crm.profiles for select to authenticated using (id = auth.uid() or crm.is_admin_or_manager());
-- Only active CRM super administrators may change CRM profile security fields.
create policy profiles_update_manager on crm.profiles for update to authenticated using (crm.is_super_admin()) with check (crm.is_super_admin());
create policy org_read on crm.organizations for select to authenticated using (crm.is_active_crm_user());
create policy org_write on crm.organizations for all to authenticated using (crm.is_active_crm_user() and (crm.is_admin_or_manager() or assigned_to = auth.uid())) with check (crm.is_active_crm_user() and (crm.is_admin_or_manager() or assigned_to = auth.uid()));
create policy contacts_read on crm.contacts for select to authenticated using (crm.is_active_crm_user());
create policy contacts_write on crm.contacts for all to authenticated using (crm.is_active_crm_user() and (crm.is_admin_or_manager() or assigned_to = auth.uid())) with check (crm.is_active_crm_user() and (crm.is_admin_or_manager() or assigned_to = auth.uid()));
create policy sources_read on crm.lead_sources for select to authenticated using (crm.is_active_crm_user());
create policy sources_manage on crm.lead_sources for all to authenticated using (crm.is_admin_or_manager()) with check (crm.is_admin_or_manager());
create policy leads_read on crm.leads for select to authenticated using (crm.is_active_crm_user());
create policy leads_write on crm.leads for all to authenticated using (crm.is_active_crm_user() and (crm.is_admin_or_manager() or assigned_to = auth.uid())) with check (crm.is_active_crm_user() and (crm.is_admin_or_manager() or assigned_to = auth.uid()));
create policy stages_read on crm.pipeline_stages for select to authenticated using (crm.is_active_crm_user());
create policy stages_manage on crm.pipeline_stages for all to authenticated using (crm.is_admin_or_manager()) with check (crm.is_admin_or_manager());
create policy opp_read on crm.opportunities for select to authenticated using (crm.is_active_crm_user());
create policy opp_write on crm.opportunities for all to authenticated using (crm.is_active_crm_user() and (crm.is_admin_or_manager() or assigned_to = auth.uid())) with check (crm.is_active_crm_user() and (crm.is_admin_or_manager() or assigned_to = auth.uid()));
create policy activities_read on crm.activities for select to authenticated using (crm.is_active_crm_user());
create policy activities_write on crm.activities for all to authenticated using (crm.is_active_crm_user() and (crm.is_admin_or_manager() or created_by = auth.uid())) with check (crm.is_active_crm_user() and (crm.is_admin_or_manager() or created_by = auth.uid()));
create policy tasks_read on crm.tasks for select to authenticated using (crm.is_active_crm_user() and (crm.is_admin_or_manager() or assigned_to = auth.uid() or created_by = auth.uid()));
create policy tasks_write on crm.tasks for all to authenticated using (crm.is_active_crm_user() and (crm.is_admin_or_manager() or assigned_to = auth.uid() or created_by = auth.uid())) with check (crm.is_active_crm_user() and (crm.is_admin_or_manager() or assigned_to = auth.uid() or created_by = auth.uid()));
create policy campaigns_read on crm.campaigns for select to authenticated using (crm.is_active_crm_user());
create policy campaigns_write on crm.campaigns for all to authenticated using (crm.is_active_crm_user() and (crm.is_admin_or_manager() or created_by = auth.uid())) with check (crm.is_active_crm_user() and (crm.is_admin_or_manager() or created_by = auth.uid()));
create policy campaign_leads_read on crm.campaign_leads for select to authenticated using (crm.is_active_crm_user());
create policy campaign_leads_write on crm.campaign_leads for all to authenticated using (crm.is_active_crm_user() and crm.is_admin_or_manager()) with check (crm.is_active_crm_user() and crm.is_admin_or_manager());
create policy products_read on crm.products_services for select to authenticated using (crm.is_active_crm_user());
create policy products_write on crm.products_services for all to authenticated using (crm.is_admin_or_manager()) with check (crm.is_admin_or_manager());
create policy documents_read on crm.documents for select to authenticated using (crm.is_active_crm_user());
create policy documents_write on crm.documents for all to authenticated using (crm.is_active_crm_user() and (crm.is_admin_or_manager() or uploaded_by = auth.uid())) with check (crm.is_active_crm_user() and (crm.is_admin_or_manager() or uploaded_by = auth.uid()));
create policy notes_read on crm.notes for select to authenticated using (crm.is_active_crm_user());
create policy notes_write on crm.notes for all to authenticated using (crm.is_active_crm_user() and (crm.is_admin_or_manager() or created_by = auth.uid())) with check (crm.is_active_crm_user() and (crm.is_admin_or_manager() or created_by = auth.uid()));
create policy audit_read on crm.audit_logs for select to authenticated using (crm.is_admin_or_manager());

revoke execute on function crm.is_admin_or_manager() from public, anon, authenticated;
grant execute on function crm.is_admin_or_manager() to authenticated;;

alter table crm.leads
    add column if not exists feedback text,
    add column if not exists follow_up_status text not null default 'Pending',
    add column if not exists amount_paid numeric(14,2) not null default 0;

  create index if not exists leads_follow_up_status_idx
    on crm.leads (follow_up_status);;

create table if not exists crm.admissions (
    id uuid primary key default gen_random_uuid(),
    lead_id uuid unique references crm.leads(id) on delete set null,
    contact_id uuid references crm.contacts(id) on delete set null,
    full_names text not null,
    telephone text,
    email text,
    program text not null,
    program_category text not null default 'Bachelor',
    stage text not null default 'New',
    application_fee numeric(14,2) not null default 0,
    application_paid numeric(14,2) not null default 0,
    acceptance_fee numeric(14,2) not null default 0,
    acceptance_paid numeric(14,2) not null default 0,
    tuition_fee numeric(14,2) not null default 0,
    tuition_paid numeric(14,2) not null default 0,
    assigned_to uuid references crm.profiles(id) on delete set null,
    follow_up_date date,
    source text,
    last_contact date,
    notes text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint admissions_stage_check check (stage in ('New','Contacted','Qualified','Application Started','Application Submitted','Admitted','Acceptance Paid','Enrolled','Lost/Dropped')),
    constraint admissions_category_check check (program_category in ('HEC','Diploma','Bachelor','Postgraduate')),
    constraint admissions_nonnegative_fees check (
      application_fee >= 0 and application_paid >= 0 and
      acceptance_fee >= 0 and acceptance_paid >= 0 and
      tuition_fee >= 0 and tuition_paid >= 0
    )
  );

  create index if not exists admissions_stage_idx on crm.admissions(stage);
  create index if not exists admissions_assigned_to_idx on crm.admissions(assigned_to);
  create index if not exists admissions_follow_up_date_idx on crm.admissions(follow_up_date);

  alter table crm.admissions enable row level security;

  drop policy if exists admissions_read on crm.admissions;
  create policy admissions_read on crm.admissions
    for select to authenticated
    using (crm.is_active_crm_user());

  drop policy if exists admissions_write on crm.admissions;
  create policy admissions_write on crm.admissions
    for all to authenticated
    using (crm.is_admin_or_manager() or assigned_to = auth.uid())
    with check (crm.is_admin_or_manager() or assigned_to = auth.uid());

  create or replace function crm.set_admissions_updated_at()
  returns trigger
  language plpgsql
  as $$
  begin
    new.updated_at = now();
    return new;
  end;
  $$;

  drop trigger if exists admissions_updated_at on crm.admissions;
  create trigger admissions_updated_at
    before update on crm.admissions
    for each row execute function crm.set_admissions_updated_at();;

create table if not exists crm.admission_payments (
    id uuid primary key default gen_random_uuid(),
    admission_id uuid not null references crm.admissions(id) on delete cascade,
    payment_type text not null,
    amount numeric(14,2) not null default 0,
    payment_date date not null default current_date,
    reference text,
    notes text,
    recorded_by uuid references crm.profiles(id) on delete set null,
    created_at timestamptz not null default now(),
    constraint admission_payments_type_check check (payment_type in ('Application','Acceptance','Tuition')),
    constraint admission_payments_amount_check check (amount > 0)
  );

  create index if not exists admission_payments_admission_idx
    on crm.admission_payments(admission_id);

  create index if not exists admission_payments_date_idx
    on crm.admission_payments(payment_date);

  alter table crm.admission_payments enable row level security;

  drop policy if exists admission_payments_read on crm.admission_payments;
  create policy admission_payments_read on crm.admission_payments
    for select to authenticated using (crm.is_active_crm_user());

  drop policy if exists admission_payments_write on crm.admission_payments;
  create policy admission_payments_write on crm.admission_payments
    for all to authenticated
    using (
      crm.is_admin_or_manager()
      or exists (
        select 1 from crm.admissions a
        where a.id = admission_payments.admission_id
          and a.assigned_to = auth.uid()
      )
    )
    with check (
      crm.is_admin_or_manager()
      or exists (
        select 1 from crm.admissions a
        where a.id = admission_payments.admission_id
          and a.assigned_to = auth.uid()
      )
    );;


-- CRM tables live in their own schema to avoid collisions with JBCS Finance
-- and the shared JBCS platform tables in public.
grant usage on schema crm to authenticated, service_role;
grant select, insert, update, delete on all tables in schema crm to authenticated, service_role;
grant usage, select on all sequences in schema crm to authenticated, service_role;
alter default privileges in schema crm grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema crm grant usage, select on sequences to authenticated, service_role;


-- Explicit API privileges for the isolated CRM schema. RLS remains the row-level boundary.
revoke all on schema crm from public, anon;
grant usage on schema crm to authenticated;
revoke all on all tables in schema crm from public, anon;
grant select, insert, update, delete on all tables in schema crm to authenticated;
revoke execute on function crm.is_active_crm_user() from public, anon;
revoke execute on function crm.is_admin_or_manager() from public, anon;
grant execute on function crm.is_active_crm_user() to authenticated;
grant execute on function crm.is_admin_or_manager() to authenticated;

revoke execute on function crm.is_super_admin() from public, anon;
grant execute on function crm.is_super_admin() to authenticated;
