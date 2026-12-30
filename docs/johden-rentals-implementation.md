# Johden Rentals — implementation notes

## Current branch
`feature/johden-rentals-foundation`

## Preview
Route: `/rentals` on the branch's Vercel preview deployment. The current dashboard preview uses sample data and is not yet a live operational Rentals system.

## Implemented in this branch
- Responsive Johden-branded dashboard screen with overview cards, collection chart, sample property list, alerts, search/filter and an in-memory add-property interaction.
- Initial isolated Rentals schema covering organisations, members, properties, units, owners, tenants, leases, charges, payments, payment allocations, deposit transactions, maintenance and audit entries.
- Row-level security policies scoped to active organisation membership.
- Membership hardening: only owners/property managers can invite or change organisation members.
- Role-specific RLS migration: property/lease/maintenance setup is restricted to owners/property managers; accountants can access financial records; direct client inserts into the audit log are revoked.
- Draft transactional payment RPC `rentals_record_payment`: validates active organisation membership and tenant/lease/charge relationships, locks charge rows, prevents allocation beyond remaining balances, requires allocations to equal the payment amount, allocates a per-organisation receipt number, updates charge balances, and writes an audit event.
- Draft `rentals_set_billing_paused` RPC: only owners/property managers can pause/resume a lease's future billing; requires a reason, records before/after state in the audit log, and does not modify existing charges or payments.
- Finance data and tables are kept separate; no automatic posting into Johden Finance.

## Important status
The SQL migrations are committed for review only. They have **not** been applied to any Supabase database, and the payment/pause RPCs have not been executed or integration-tested. The latest Vercel build status must be checked before assuming the newest commits are deployed. The UI is still sample-data only. Do not use this as a live property-management system yet.

## Required next implementation and verification
1. Provision Rentals organisations and their first owner memberships through a secure JBCS Super Admin workflow; do not allow public users to create their own privileged membership.
2. Wire the Rentals UI to authenticated server-side data access and Rentals-only tables.
3. Implement and test idempotent rent charge generation per lease, due-date calendar rules (including 29th/30th/31st), and missed-cycle review without silent backfill.
4. Add database-enforced deposit refund/deduction approval with no self-approval, plus immutable transaction history.
5. Add payment reversal/correction workflows and verify receipt reprints preserve the original number.
6. Add tenant-isolation, role-permission, concurrency, receipt uniqueness and payment-allocation tests.
7. Add subscription status/limits and export-safe expiry behavior.
8. Run build, lint, migration tests, role tests, tenant-isolation tests and manual preview checks.
9. Keep the preview separate until the user approves production rollout.

## Business rules to preserve
- UGX default currency.
- Manual payment recording at launch; receipt numbers unique per organisation.
- Partial payments leave the remaining balance outstanding.
- No silent deletion of confirmed payments; reverse/correct with an audit trail.
- Deposits are separate from rent income.
- Late fees are manually applied by authorised staff with a reason.
- Owner payments and deposit refunds require a separate authorised approver.
- Rent term changes must not rewrite historical lease terms or existing charges.
- No automatic posting into Johden Finance in the first release.
