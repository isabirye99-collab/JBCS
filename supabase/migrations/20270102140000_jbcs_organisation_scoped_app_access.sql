-- Organisation-scoped access assignments for paid JBCS applications.
-- Apply only after review to an explicitly chosen Preview database.
alter table public.jbcs_user_app_access
  add column if not exists organisation_id uuid;

do $block$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'jbcs_user_app_access_organisation_id_fkey'
      and conrelid = 'public.jbcs_user_app_access'::regclass
  ) then
    alter table public.jbcs_user_app_access
      add constraint jbcs_user_app_access_organisation_id_fkey
      foreign key (organisation_id)
      references public.jbcs_organisations(id)
      on delete restrict;
  end if;
end;
$block$;

create index if not exists jbcs_user_app_access_org_app_active_idx
  on public.jbcs_user_app_access(organisation_id, application_id, is_active)
  where organisation_id is not null;

-- Fail closed for existing paid-app assignments that were created before they
-- were linked to a customer organisation. They must be re-granted through the
-- Control Centre only after the organisation has an active, current subscription.
-- This will deactivate legacy Clinic/Rentals/Johden AI assignments with no org link.
update public.jbcs_user_app_access as access
set is_active = false,
    updated_at = now()
from public.jbcs_applications as app
where app.id = access.application_id
  and app.slug in ('clinic', 'rentals', 'ai')
  and access.is_active = true
  and (
    access.organisation_id is null
    or not exists (
      select 1
      from public.jbcs_organisations as organisation
      join public.jbcs_organisation_subscriptions as subscription
        on subscription.organisation_id = organisation.id
       and subscription.application_id = app.id
      where organisation.id = access.organisation_id
        and organisation.status = 'approved'
        and subscription.status = 'active'
        and subscription.starts_at <= current_date
        and subscription.current_period_end >= current_date
    )
  );
