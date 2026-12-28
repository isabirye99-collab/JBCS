-- Central Johden Business Suite application registry and staff access model.
-- This is additive only: it does not modify Finance tables or existing records.
-- Bootstrap the first platform administrator by inserting their auth.users UUID into
-- public.jbcs_platform_admins using the SQL editor after review.

create table if not exists public.jbcs_applications (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z][a-z0-9-]*$'),
  name text not null,
  app_url text,
  description text,
  is_active boolean not null default false,
  is_ready boolean not null default false,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.jbcs_platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_active boolean not null default true,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.jbcs_user_app_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  application_id uuid not null references public.jbcs_applications(id) on delete restrict,
  role text not null default 'staff',
  permissions jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, application_id)
);

create index if not exists jbcs_user_app_access_user_active_idx
  on public.jbcs_user_app_access(user_id, is_active);
create index if not exists jbcs_user_app_access_app_active_idx
  on public.jbcs_user_app_access(application_id, is_active);

create or replace function public.is_jbcs_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.jbcs_platform_admins a
    where a.user_id = auth.uid()
      and a.is_active = true
  );
$$;

revoke all on function public.is_jbcs_platform_admin() from public, anon;
grant execute on function public.is_jbcs_platform_admin() to authenticated, service_role;

alter table public.jbcs_applications enable row level security;
alter table public.jbcs_platform_admins enable row level security;
alter table public.jbcs_user_app_access enable row level security;

drop policy if exists jbcs_applications_read_active on public.jbcs_applications;
create policy jbcs_applications_read_active
  on public.jbcs_applications for select to authenticated
  using (is_active = true or public.is_jbcs_platform_admin());

drop policy if exists jbcs_applications_manage_admin on public.jbcs_applications;
create policy jbcs_applications_manage_admin
  on public.jbcs_applications for all to authenticated
  using (public.is_jbcs_platform_admin())
  with check (public.is_jbcs_platform_admin());

drop policy if exists jbcs_platform_admins_read_self_or_admin on public.jbcs_platform_admins;
create policy jbcs_platform_admins_read_self_or_admin
  on public.jbcs_platform_admins for select to authenticated
  using (user_id = auth.uid() or public.is_jbcs_platform_admin());

drop policy if exists jbcs_platform_admins_manage_admin on public.jbcs_platform_admins;
create policy jbcs_platform_admins_manage_admin
  on public.jbcs_platform_admins for all to authenticated
  using (public.is_jbcs_platform_admin())
  with check (public.is_jbcs_platform_admin());

drop policy if exists jbcs_user_app_access_read_self_or_admin on public.jbcs_user_app_access;
create policy jbcs_user_app_access_read_self_or_admin
  on public.jbcs_user_app_access for select to authenticated
  using (user_id = auth.uid() or public.is_jbcs_platform_admin());

drop policy if exists jbcs_user_app_access_manage_admin on public.jbcs_user_app_access;
create policy jbcs_user_app_access_manage_admin
  on public.jbcs_user_app_access for all to authenticated
  using (public.is_jbcs_platform_admin())
  with check (public.is_jbcs_platform_admin());

revoke all on public.jbcs_applications, public.jbcs_platform_admins, public.jbcs_user_app_access from anon;
grant select, insert, update, delete on public.jbcs_applications, public.jbcs_platform_admins, public.jbcs_user_app_access to authenticated, service_role;

-- Register apps as disabled and not ready until their live route, authentication,
-- data permissions and access checks have been verified. Never assume Finance is ready.
insert into public.jbcs_applications (slug, name, app_url, description, is_active, is_ready, sort_order)
values
  ('finance', 'Finance', 'https://finance.johden.com', 'JBCS finance and accounting', false, false, 10),
  ('crm', 'CRM', 'https://crm.johden.com', 'Customer relationship management', false, false, 20),
  ('ai', 'Johden AI', null, 'AI business assistant and automation', false, false, 30),
  ('clinic', 'Clinic', null, 'Clinic operations and records', false, false, 40),
  ('rentals', 'Rentals', null, 'Property, tenant and rental management', false, false, 50)
on conflict (slug) do nothing;
