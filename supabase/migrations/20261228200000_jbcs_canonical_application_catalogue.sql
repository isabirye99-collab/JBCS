-- Align the central Control Centre registry with the canonical JBCS product catalogue.
-- Additive and non-destructive: preserves access assignment IDs and never enables an application.

-- Reuse the existing legacy AI/Clinic application rows where possible so any access
-- assignment foreign keys remain intact while moving their identifiers to canonical slugs.
update public.jbcs_applications legacy
set slug = 'johdenai',
    name = 'JohdenAI',
    app_url = 'https://ai.johden.com',
    description = 'AI business assistant and website inquiry support',
    sort_order = 30,
    updated_at = now()
where legacy.slug = 'ai'
  and not exists (
    select 1
    from public.jbcs_applications canonical
    where canonical.slug = 'johdenai'
  );

update public.jbcs_applications legacy
set slug = 'clinic-management',
    name = 'Johden Clinic Management',
    app_url = null,
    description = 'Clinic operations, appointments, patient administration and billing',
    sort_order = 70,
    updated_at = now()
where legacy.slug = 'clinic'
  and not exists (
    select 1
    from public.jbcs_applications canonical
    where canonical.slug = 'clinic-management'
  );

insert into public.jbcs_applications as current_app
  (slug, name, app_url, description, is_active, is_ready, sort_order)
values
  ('finance', 'Johden Finance', 'https://finance.johden.com',
   'Finance, invoicing, expenses, payments and business reporting', false, false, 10),
  ('crm', 'Johden CRM', 'https://crm.johden.com',
   'Customer relationships, leads, sales pipelines and follow-up work', false, false, 20),
  ('johdenai', 'JohdenAI', 'https://ai.johden.com',
   'AI business assistant and website inquiry support', false, false, 30),
  ('distribution-manager', 'Johden Distribution Manager', null,
   'Product catalogue, inventory, stock movement, distribution and sales operations', false, false, 40),
  ('rentals', 'Johden Rentals', null,
   'Properties, units, tenants, leases, rent collection, arrears and maintenance', false, false, 50),
  ('johden-home', 'Johden Home', null,
   'Household and property service experience, customer requests and related workflows', false, false, 60),
  ('clinic-management', 'Johden Clinic Management', null,
   'Clinic operations, appointments, patient administration and billing', false, false, 70)
on conflict (slug) do update
set name = excluded.name,
    app_url = coalesce(excluded.app_url, current_app.app_url),
    description = excluded.description,
    sort_order = excluded.sort_order,
    updated_at = now();

-- Intentionally do not set is_ready or is_active on existing rows.
-- Each application must pass deployment, authentication, database and authorization
-- verification before it may be enabled from the Control Centre.
