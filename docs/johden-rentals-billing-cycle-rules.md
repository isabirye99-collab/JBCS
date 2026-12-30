# Johden Rentals — rent billing cycle rules

Status: implementation specification; not yet implemented or tested in the database.

## Anchor rule
Each lease's `first_due_date` is the anchor for its schedule. Calculate every later due date from that original anchor and the lease's `billing_frequency`; do not repeatedly add one month to the previously clamped date.

Supported intervals:
- `monthly`: 1 month
- `quarterly`: 3 months
- `six_monthly`: 6 months
- `annual`: 12 months

For each cycle, preserve the anchor day-of-month where possible. If the target month has fewer days, clamp the due date to that month's final calendar day. Keep the original anchor day for subsequent cycles.

Examples for monthly billing:
| First due date | Following due dates |
| --- | --- |
| 2027-01-31 | 2027-02-28, 2027-03-31, 2027-04-30, 2027-05-31 |
| 2028-01-31 | 2028-02-29, 2028-03-31, 2028-04-30 |
| 2027-01-30 | 2027-02-28, 2027-03-30, 2027-04-30 |
| 2027-01-29 | 2027-02-28, 2027-03-29, 2027-04-29 |

## Charge generation safety
1. Only active leases with billing not paused are eligible for new automatic rent charges.
2. Do not generate a charge before its due date.
3. Generate charges using a unique lease + charge type + period start + period end key so retrying a scheduled job cannot create duplicates.
4. Existing charges and payments are never rewritten when lease terms change.
5. A paused lease does not receive new automatic charges during the pause. Existing charges remain due and collectible.
6. Resuming billing does not silently backfill every skipped period. Create a review item for an authorised manager to decide how to handle missed cycles.
7. The billing job must be safe to retry. A messaging failure must not create another charge.
8. Mark a charge overdue when the due date has passed and its remaining balance is greater than zero; a partial payment does not clear the overdue balance.
9. Use the organisation/lease time zone setting when available; until then, document and consistently use the server date boundary. Do not mix browser-local dates and server UTC timestamps for due-date decisions.
10. Any manual charge adjustment or void requires an actor, reason and audit event.

## Required tests before activation
- Month-end clamping across leap and non-leap years.
- Quarterly, six-monthly and annual cycles anchored to the first due date.
- Job retry and concurrent execution do not duplicate a charge.
- Pausing leaves historical charges untouched and suppresses future charges.
- Resuming does not auto-backfill missed periods.
- Partial payment leaves remaining balance open/overdue.
- A lease whose terms change retains the historical rent/period on existing charges.
