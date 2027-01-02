-- Central Control Centre settings and append-only administrative audit history.
-- Apply to the JBCS Website Supabase preview database before using these screens.
create table if not exists public.jbcs_platform_settings (
  setting_key text primary key check (setting_key in ('platform_name','support_email','support_phone','default_currency')),
  setting_value jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.jbcs_admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_email text not null,
  action text not null,
  entity_type text not null,
  entity_id text,
  summary text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists jbcs_admin_audit_log_created_at_idx on public.jbcs_admin_audit_log (created_at desc);
create index if not exists jbcs_admin_audit_log_entity_idx on public.jbcs_admin_audit_log (entity_type, entity_id);
alter table public.jbcs_platform_settings enable row level security;
alter table public.jbcs_admin_audit_log enable row level security;
revoke all on public.jbcs_platform_settings from anon, authenticated;
revoke all on public.jbcs_admin_audit_log from anon, authenticated;
grant all on public.jbcs_platform_settings to service_role;
grant all on public.jbcs_admin_audit_log to service_role;
insert into public.jbcs_platform_settings (setting_key, setting_value)
values ('platform_name', '"Johden Business Consultancy Services"'::jsonb), ('support_email', '""'::jsonb), ('support_phone', '""'::jsonb), ('default_currency', '"UGX"'::jsonb)
on conflict (setting_key) do nothing;
