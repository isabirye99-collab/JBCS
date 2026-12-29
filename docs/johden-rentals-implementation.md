# Johden Rentals — implementation notes

## Current branch
`feature/johden-rentals-foundation`

## Preview
Route: `/rentals` on the branch's Vercel preview deployment. This is a preview-only UI and uses sample data.

## Implemented in this branch
- Responsive Johden-branded dashboard screen.
- Overview cards, collection chart, sample property list, alerts, activity and upcoming dates.
- Search/filter and an add-property interaction using in-memory sample state.
- Initial isolated Rentals schema covering organisations, members, properties, units, owners, tenants, leases, charges, payments, payment allocations, deposit transactions, maintenance and audit entries.
- Row-level security policies scoped to active organisation membership.
- Follow-up migration that restricts membership administration to owners/property managers.
- No changes to Finance tables or production data.

## Important status
The SQL migrations are committed for review only. They have **not** been applied to any Supabase database. No database-backed Rentals workflows should be considered live until the migrations have been reviewed and applied to a non-production environment, authenticated access is wired in, and tests pass.

## Before pilot use
1. Confirm how a new Rentals organisation is provisioned by the JBCS Super Admin and how its first owner membership is created.
2. Confirm/implement auth session handling for the Rentals route and enforce membership checks server-side.
3. Wire the UI to Rentals-only tables; never reuse Finance tables for rent charges, deposits or payments.
4. Implement atomic payment allocation and receipt numbering per organisation.
5. Implement rent charge generation with idempotency, tenancy-specific due dates, pause/resume audit, missed-cycle review, and month-end date edge-case handling.
6. Implement deposit refund/deduction approval with no self-approval and immutable history.
7. Add audit events for sensitive actions; verify tenant isolation and role tests.
8. Add subscription status/limits and export-safe expiry behavior.
9. Run build, lint, migration tests, role tests, tenant-isolation tests and manual preview checks.
10. Keep the preview separate until the user approves production rollout.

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
