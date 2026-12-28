-- Add independent monthly and annual price options to each software product.
-- Additive only: preserves existing finance, invoices, expenses, contacts and payment data.

alter table public.jbcs_pricing_catalog
  add column if not exists monthly_pricing_model text not null default 'quote'
    check (monthly_pricing_model in ('quote', 'fixed', 'starting_at', 'free')),
  add column if not exists monthly_price_amount numeric(14,2),
  add column if not exists annual_pricing_model text not null default 'quote'
    check (annual_pricing_model in ('quote', 'fixed', 'starting_at', 'free')),
  add column if not exists annual_price_amount numeric(14,2);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'jbcs_pricing_monthly_amount_matches_model') then
    alter table public.jbcs_pricing_catalog
      add constraint jbcs_pricing_monthly_amount_matches_model check (
        (monthly_pricing_model in ('fixed', 'starting_at') and monthly_price_amount is not null and monthly_price_amount > 0)
        or (monthly_pricing_model in ('quote', 'free') and (monthly_price_amount is null or monthly_price_amount = 0))
      );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'jbcs_pricing_annual_amount_matches_model') then
    alter table public.jbcs_pricing_catalog
      add constraint jbcs_pricing_annual_amount_matches_model check (
        (annual_pricing_model in ('fixed', 'starting_at') and annual_price_amount is not null and annual_price_amount > 0)
        or (annual_pricing_model in ('quote', 'free') and (annual_price_amount is null or annual_price_amount = 0))
      );
  end if;
end $$;

-- Preserve any existing legacy software price as the matching billing option.
update public.jbcs_pricing_catalog
set monthly_pricing_model = case when billing_period = 'monthly' then pricing_model else 'quote' end,
    monthly_price_amount = case when billing_period = 'monthly' then price_amount else null end,
    annual_pricing_model = case when billing_period = 'annual' then pricing_model else 'quote' end,
    annual_price_amount = case when billing_period = 'annual' then price_amount else null end
where offering_type = 'software';

insert into public.jbcs_pricing_catalog
  (slug, name, offering_type, short_description, pricing_model, price_amount, currency, billing_period,
   monthly_pricing_model, monthly_price_amount, annual_pricing_model, annual_price_amount,
   price_note, features, is_published, sort_order)
values
  ('finance','Johden Finance','software','Finance, invoicing, expenses, customer balances and business reporting in one connected workspace.','quote',null,'UGX','monthly','quote',null,'quote',null,'Choose monthly or annual billing. Contact Johden for a subscription quote tailored to your business.','["Invoicing and payment tracking","Expense and supplier management","Customer balances and ageing","Financial and management reports"]'::jsonb,true,10),
  ('crm','Johden CRM','software','Manage leads, follow-ups, sales pipelines, staff activity and customer relationships in one place.','quote',null,'UGX','monthly','quote',null,'quote',null,'Choose monthly or annual billing. Contact Johden for a subscription quote tailored to your team.','["Lead and contact management","Sales pipeline and follow-up tasks","Team activity and reporting","Role-based access"]'::jsonb,true,20),
  ('johdenai','JohdenAI','software','AI-powered business assistance for website inquiries, customer questions and enquiry capture.','quote',null,'UGX','monthly','quote',null,'quote',null,'Choose monthly or annual billing. Contact Johden for a subscription quote based on your needs.','["Website inquiry assistance","Customer enquiry capture","Business-focused responses","Integration options"]'::jsonb,true,30),
  ('distribution-manager','Johden Distribution Manager','software','Tools for managing products, stock movement, distribution activity and sales operations.','quote',null,'UGX','monthly','quote',null,'quote',null,'Choose monthly or annual billing. Contact Johden for a subscription quote based on your operation.','["Product and stock tracking","Distribution records","Sales operations","Business reporting"]'::jsonb,true,40),
  ('rentals','Johden Rentals','software','Property management for landlords and property managers, covering units, tenants, leases, rent cycles, arrears and maintenance.','quote',null,'UGX','monthly','quote',null,'quote',null,'Choose monthly or annual billing. Contact Johden for options based on your property portfolio.','["Properties and units","Tenants and leases","Rent tracking and arrears","Maintenance and expenses"]'::jsonb,true,50),
  ('johden-home','Johden Home','software','A digital home and property service experience to help customers explore and manage property-related needs.','quote',null,'UGX','monthly','quote',null,'quote',null,'Choose monthly or annual billing. Contact Johden to confirm the right plan.','["Property-focused digital experience","Customer inquiry support","Service information","Product updates and support"]'::jsonb,true,60),
  ('clinic-management','Johden Clinic Management','software','Clinic operations software for patient registration, appointments, billing and day-to-day administration.','quote',null,'UGX','monthly','quote',null,'quote',null,'Choose monthly or annual billing. Contact Johden for a subscription quote suited to your clinic.','["Patient registration","Appointment and visit management","Billing support","Operational reporting"]'::jsonb,true,70)
on conflict (slug) do nothing;

update public.jbcs_pricing_catalog set sort_order = 50 where slug = 'rentals' and offering_type = 'software';
update public.jbcs_pricing_catalog set sort_order = 80 where slug = 'app-development' and offering_type = 'service';
