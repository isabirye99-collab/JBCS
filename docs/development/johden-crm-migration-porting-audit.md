# Johden CRM database migration porting audit

**Status:** Audit inventory only. No database changes have been applied.

**Source reviewed:** `isabirye99-collab/ai-social-bot`, branch `feature/johden-crm-copy`, path `crm/supabase/migrations/`.

**Destination reviewed:** `isabirye99-collab/JBCS`, branch `feature/johden-crm-integration`, path `apps/johden-crm/supabase/migrations/`.

## Findings

- Source CRM migration inventory contains **76 SQL migration files**.
- Johden CRM currently contains **5 files with matching migration names**.
- The remaining migrations are not yet ported into the Johden CRM folder.
- A matching filename does not establish that a migration is safe to run. All SQL must be reviewed for CIU-only data/fields, schema-qualified objects, policies, grants, triggers, RPCs, storage, and assumptions about existing tables.
- The `20260923103357_add_ciu_lead_fields.sql` migration must be reviewed rather than copied blindly because its filename and origin are CIU-specific.
- All CRM operational objects must remain in the `crm` schema (and any explicitly reviewed private schema), while the JBCS app registry remains separate in `public`.
- The CRM schema must not be created or migrated in the CIU CRM Supabase project.
- Do not apply these migrations to the JBCS Website Supabase project until the full dependency order, RLS, grants, API schema exposure, and application usage are verified. No migration is authorized by this audit document.

## Source migration inventory

- [ ] `20260905153019_initial_crm_schema.sql` — Present in Johden CRM copy — must still be audited/adapted
- [ ] `20260905153033_lock_down_security_functions.sql` — Present in Johden CRM copy — must still be audited/adapted
- [ ] `20260923103357_add_ciu_lead_fields.sql` — Present in Johden CRM copy — must still be audited/adapted
- [ ] `20260924101314_create_admissions_pipeline.sql` — Present in Johden CRM copy — must still be audited/adapted
- [ ] `20260924101617_add_admission_payments_and_conversion_support.sql` — Present in Johden CRM copy — must still be audited/adapted
- [ ] `20260924101726_link_admission_activities.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20260924101922_add_admission_tracking.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261007125750_lock_super_admin_settings_and_role_management.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261007132309_auto_assign_leads_to_salespeople.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261007132539_marketing_campaign_tracking_and_import_batches.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261007132602_allow_marketing_role_campaign_management.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261007164549_phase_2_notifications_referral_agents_indexes.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261013170000_social_media_whatsapp_foundation.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261105151211_allow_marketing_role_partnership_access.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261112100000_strategy_planning_foundation.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261112120000_strategy_governance_foundation.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261112150000_strategy_weekly_report_lock.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261112170000_strategy_attention_owners.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261112170000_strategy_governance_audit_hardening.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261112180000_strategy_audit_coverage.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261112190000_strategy_audit_append_only.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261112200000_strategy_weekly_report_review_guard.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261112210000_strategy_report_history_guard.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261112220000_strategy_approval_decision_history.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261112230000_strategy_report_guard_overlap_fix.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261113090000_strategy_budget_itemized_tracking.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261113100000_strategy_intake_budget_allocations.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261113100000_strategy_planning_foundation.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261113101500_strategy_policy_schema_access.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261113113000_strategy_intake_strategy_achieved_enrolment.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261113114500_mark_2026_budget_approved.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261113130000_strategy_framework_and_intake_strategies.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261113150000_strategy_intake_quantity_rate.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261115190000_strategy_intake_activity_unique.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261117143000_restore_alumni_duplicate_candidates_view.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261117160000_school_student_contacts.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261117173000_public_school_student_registration.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261117190000_call_centre_whatsapp_engagement.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261118095440_task_priority.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261118100000_lead_intake_tracking.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261118113000_atomic_lead_intake_transfer.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261118140000_intake_tracking_for_tasks.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261118143000_intake_tracking_for_admissions.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261118160000_partnership_mou_foundation.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261118163000_partnership_quarterly_review_schedule.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261118170000_campaign_strategy_links.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261118170000_partnership_review_completion.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261118173000_partnership_review_tasks.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261123170000_task_assigned_lead_visibility.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261123183000_link_engagement_interactions_to_leads_tasks.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261123184500_secure_engagement_lead_assignment.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `202611240001_short_courses_module.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261127140000_salesperson_contact_review_history.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261127150000_create_alumni_work_tasks.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261127170000_salesperson_calendar_absence_report_snapshots.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261127180000_align_salesperson_call_interactions.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261127190000_restrict_engagement_interaction_mutations.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261204131158_student_enrolment_salesperson_edit_access.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261204131242_tighten_student_enrolment_salesperson_scope.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261207090000_allow_student_enrolment_module_staff_updates.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261209120000_student_sources_referrals_commissions.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261209122351_student_source_import_review_workflow.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261209130000_guard_referral_commission_approval.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261209130000_student_source_import_publish_tracking.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261209131000_student_source_response_import_insert_policy.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261209140000_walk_ins_front_desk.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261215130000_student_source_feedback_responses.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261215140000_grant_student_source_response_import_insert.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261215150000_split_call_centre_whatsapp_modules.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261218090000_strategy_budget_expense_register.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `20261218093000_strategy_expense_approval_budget_guard.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `202612220001_mobile_push_tokens.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `202612220002_mobile_notification_queue.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `202612220003_mobile_notification_dispatch.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `202612220004_mobile_notification_recovery.sql` — Not yet present in Johden CRM migration folder — audit and port only if required
- [ ] `202612220005_public_login_branding.sql` — Not yet present in Johden CRM migration folder — audit and port only if required

## Required gates before database application

1. Map every CRM screen/API query to the required tables, views, functions, and storage buckets.
2. Port the minimum complete migration chain in dependency order; preserve the source migration filenames for traceability and document every adaptation.
3. Resolve the `module_permissions` type mismatch: the initial schema uses `text[]`, while at least one source policy uses JSONB containment syntax. Standardize the column and all policies before applying.
4. Review public form routes separately from staff routes; public inserts must be narrowly constrained by RLS and must not expose CRM records.
5. Verify all tables have RLS enabled and that grants do not accidentally expose data through the Data API.
6. Configure the Supabase API exposed schemas deliberately to include `crm` only after the schema is ready. Do not change Finance's existing schema behavior.
7. Run a fresh build and automated schema/policy checks, then test with a non-admin staff account and a user without CRM access.
8. Apply the reviewed migration only after explicit approval; verify existing Finance table definitions and row counts remain unchanged afterward.

## Current release status

- Integrated application build: previously passed in GitHub Actions.
- CRM schema: **not ready / not applied**.
- Central application registry migration: **not applied**.
- CRM domain: **not enabled / not verified live**.
- Finance production data: must remain untouched.


## Integration work completed after this audit was created

- Ported the School Database, Partnerships, Alumni, Short Courses, and Advanced CRM module pages into `apps/johden-crm/app/`, using the isolated CRM Supabase client and Johden brand colours.
- Ported password recovery/reset, verification-code, set-password, public lead-capture, alumni-update, and short-course application pages; their Supabase client imports point to the CRM client.
- Registered these modules and routes in the integrated `app/crm-internal/[[...slug]]/page.tsx` dispatcher.
- Expanded the CRM navigation to include the main modules and their module-permission gates.
- The latest GitHub Actions build for commit `90f36f0fce0c2ebdf727f317990c960f2254672e` completed successfully. This is a development-branch CI result, not confirmation of a production deployment or database readiness.
- Nested alumni/partnership/report pages still require a dedicated route-by-route review; do not infer that every source CRM subroute has been ported just because the main module pages compile.
