-- Editable Johden public pricing catalogue.
-- Additive only: does not change existing Finance, CRM or customer records.

create table if not exists public.jbcs_pricing_catalog (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z][a-z0-9-]*$'),
  name text not null,
  offering_type text not null default 'software' check (offering_type in ('software', 'service')),
  short_description text not null default '',
  pricing_model text not null default 'quote' check (pricing_model in ('quote', 'fixed', 'starting_at', 'free')),
  price_amount numeric(14,2),
  currency text not null default 'UGX' check (currency in ('UGX', 'USD', 'EUR', 'KES', 'TZS')),
  billing_period text not null default 'custom' check (billing_period in ('one_time', 'monthly', 'annual', 'per_unit', 'per_project', 'custom')),
  price_note text,
  features jsonb not null default '[]'::jsonb check (jsonb_typeof(features) = 'array'),
  is_published boolean not null default false,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint jbcs_pricing_amount_matches_model check (
    (pricing_model in ('fixed', 'starting_at') and price_amount is not null and price_amount > 0)
    or (pricing_model in ('quote', 'free') and (price_amount is null or price_amount = 0))
  )
);
create index if not exists jbcs_pricing_public_order_idx on public.jbcs_pricing_catalog (is_published, sort_order);
alter table public.jbcs_pricing_catalog enable row level security;
drop policy if exists jbcs_pricing_public_read on public.jbcs_pricing_catalog;
create policy jbcs_pricing_public_read on public.jbcs_pricing_catalog for select to anon, authenticated using (is_published = true);
drop policy if exists jbcs_pricing_platform_admin_manage on public.jbcs_pricing_catalog;
create policy jbcs_pricing_platform_admin_manage on public.jbcs_pricing_catalog for all to authenticated using (public.is_jbcs_platform_admin()) with check (public.is_jbcs_platform_admin());
grant select on public.jbcs_pricing_catalog to anon, authenticated;
grant all privileges on public.jbcs_pricing_catalog to service_role;

insert into public.jbcs_pricing_catalog
  (slug, name, offering_type, short_description, pricing_model, price_amount, currency, billing_period, price_note, features, is_published, sort_order)
values
  ('rentals','Johden Rentals','software','Property management for landlords and property managers, covering units, tenants, leases, rent cycles, arrears and maintenance.','quote',null,'UGX','monthly','Contact Johden for subscription options based on your property portfolio.','["Properties and units","Tenants and leases","Rent tracking and arrears","Maintenance and expenses"]'::jsonb,true,10),
  ('app-development','App Development','service','Custom web and mobile application development shaped around your users, workflows, integrations and support requirements.','quote',null,'UGX','per_project','Final project pricing depends on scope, complexity, integrations, delivery stages and ongoing support.','["Requirements and scope","Web or mobile application","Integration planning","Deployment and support options"]'::jsonb,true,20)
on conflict (slug) do nothing;
