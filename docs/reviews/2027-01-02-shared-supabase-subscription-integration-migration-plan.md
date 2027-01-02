# JBCS shared Supabase subscription integration — migration review

**Review date:** 2 January 2027  
**Status:** Review plan only. No migration has been applied by this work. No PR has been merged and no Production deployment or DNS change has been made.

## Decision and safety boundary

The available JBCS Website Supabase project (`uqhhsaxadlewiiezfews`) is shared by Johden Finance, Control Centre, Clinic and Rentals. A Vercel Preview deployment does **not** create an isolated database. Therefore, applying either pending migration to this project changes the shared live schema and must be treated as a coordinated shared-database change.

Do not use the other available Supabase project as a substitute: it contains CIU CRM data. Do not apply the migrations until a recoverable backup, migration-ledger review, legacy access reconciliation and explicit approval are complete.

## Intended behaviour

1. Control Centre creates a subscription record and requests an invoice through a server-only Finance endpoint.
2. Finance creates or reuses one Draft invoice for the subscription's billing period. Finance remains the source of truth for invoice approval and payments.
3. Control Centre checks the exact linked invoice in Finance. Only a Finance invoice with status `paid`, `amount_paid >= total`, and matching subscription amount/currency can activate a subscription.
4. New Clinic, Rentals and Johden AI access grants require an approved organisation and an active subscription covering the current Uganda-local date, as well as an enabled and ready application.
5. Local payment records in Control Centre must not independently verify payment or activate access.

## Current read-only baseline

The most recent read-only inspection found:

- The migration ledger already contains the Control Centre organisation/subscription and settings/audit foundations. Verify the exact applied migration names and checksums immediately before planning execution.
- Neither the new Finance invoice-sync migration nor the organisation-scoped access migration was present in the ledger.
- One approved organisation and one pending Rentals subscription were present. The Rentals subscription had no `starts_at` date.
- Two active Clinic access assignments existed; no active Rentals or Johden AI assignments were found.
- Clinic and Finance were marked active/ready in the application registry. Rentals and Johden AI were inactive/not ready.
- The two active Clinic assignments' purpose is not yet confirmed. Do not automatically deactivate or reassign them.

Counts can change; re-run a read-only baseline before any migration window.

## Pending schema changes

### A. Finance invoice-sync migration

File in the Finance repository: `supabase/migrations/20270102120000_control_centre_subscription_invoice_sync.sql`.

It adds the subscription-to-invoice reference/sync fields, a private invoice-link table, an invoice-creation RPC and indexes. The revised draft also records a billing-period identity and rejects a duplicate invoice for the same subscription period under a different idempotency key. It checks the stored subscription amount/currency, approved organisation and Finance customer before invoice creation. The link table has RLS enabled with no browser-role policies and grants access to the server-side `service_role` only.

Impact/risk:
- It adds columns to the existing `jbcs_organisation_subscriptions` table and references existing Finance `invoices`, `business_contacts` and `business_workspaces`.
- The link table uses `ON DELETE RESTRICT` for invoices, intentionally favouring invoice correction/voiding over deletion.
- The RPC relies on the existing `create_workspace_invoice` workflow to create Draft invoices and requires a verified JBCS workspace and billing actor.
- This migration will not run until the Control Centre subscription table exists in the target schema. Confirm dependencies and migration ledger before execution.

### B. Organisation-scoped access migration

File in the JBCS repository: `supabase/migrations/20270102140000_jbcs_organisation_scoped_app_access.sql`.

It adds nullable `organisation_id`, a foreign key and an index to `jbcs_user_app_access`. The current draft is schema-only and deliberately does not modify existing access assignments.

Impact/risk:
- New access-grant code requires an approved organisation and a current active subscription for Clinic, Rentals and Johden AI.
- Existing Clinic assignments remain unchanged during this schema step. Review and map each legacy assignment to its intended organisation/subscription before any explicit access transition.
- Do not reintroduce a bulk update that deactivates legacy assignments as part of the initial schema migration.

## Coordinated migration order

1. **Preflight:** take a recoverable database snapshot/backup; export the relevant migration ledger, table definitions, constraints, indexes and row counts. Verify the exact project ref and confirm that no other deployment is applying migrations.
2. **Ledger reconciliation:** confirm the Control Centre foundation and settings/audit migrations are already applied, and identify the single authoritative migration history for this shared database. Do not replay already-applied foundation migrations or independently run both repository histories without reconciliation.
3. **Finance schema:** after reviewing the final Finance migration and confirming its prerequisite tables/functions, apply the Finance invoice-sync schema as one controlled, logged change to the explicitly approved target database.
4. **Access schema:** apply the schema-only organisation access migration. Do not deactivate existing access assignments in this step.
5. **Legacy reconciliation:** inspect each existing Clinic assignment, identify the intended organisation and verify the organisation/subscription. Record the decision and actor in the audit log before any revoke/regrant. Do not guess based on email alone.
6. **Configuration:** verify the Finance workspace UUID and billing actor UUID. Confirm the shared integration secret is set on both Preview projects without displaying or sharing it, and confirm the Control Centre Preview URL points to the Finance Preview invoice endpoint.
7. **Preview validation:** test using a designated test organisation/subscription and inspect the invoice directly in Finance. Do not use a real customer as a test fixture.
8. **Release gate:** keep both PRs draft until builds pass and all cases below pass. Production deployment, DNS changes, merges and any access transition require separate explicit approval.

## Required test matrix

- Valid subscription produces one Draft invoice visible in Finance.
- Retry with the same key reuses the same invoice.
- Same subscription period with a different key is rejected.
- Wrong subscription, organisation/customer, workspace, amount or currency is rejected without marking sync complete.
- Invalid secret and missing configuration are rejected safely.
- Draft, unpaid and partial-paid invoices do not activate access.
- Fully paid invoice activates only the matching subscription when the organisation is approved and the application is active/ready.
- Expired period, suspended organisation, disabled/not-ready application and wrong invoice/subscription link are rejected.
- Paid-app access grants without an organisation, without a current active subscription, or for an unapproved organisation are rejected.
- CRM and Finance access behaviour remains unchanged by paid-app organisation gating.
- Existing Clinic access remains unchanged until each assignment has been explicitly reviewed.

## Recovery and stop conditions

- If preflight counts or schema differ from this review, stop and refresh the plan before applying anything.
- If a migration fails, stop and inspect the exact error and database state. Do not blindly rerun SQL or edit the migration ledger.
- If an invoice is incorrect, use Finance's reviewed correction/void process; do not delete invoices to work around a link.
- If access must be restored, first verify the organisation, subscription period and application readiness, then use an audited grant.
- Do not roll back unrelated Finance tables or shared application data. Any rollback script must be prepared and reviewed against the exact applied migration and data state.

## Explicitly not done

- No migration applied to Supabase.
- No existing Clinic access assignment changed.
- No PR merged.
- No Production deployment, domain assignment or DNS changed.
- No secrets or service-role keys copied into source code.
