-- Organisation-scoped access assignments for paid JBCS applications.
-- Apply only after review to an explicitly chosen Preview database.
--
-- This is a schema-only step. Existing Clinic/Rentals/Johden AI access assignments
-- are intentionally NOT deactivated here. Reconcile each legacy assignment with
-- its intended organisation and subscription, then perform any access transition
-- through an auditable, explicitly reviewed follow-up change.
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

-- The Control Centre API must enforce organisation approval and a current active
-- subscription before granting new paid-app access. Legacy rows remain unchanged
-- until their purpose and owner have been confirmed.
