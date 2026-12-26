# JohdenAI Release Test Plan

This checklist is for the `feature/johden-public-ai-widget` preview only. It is not evidence that a test has passed; mark each item only after running it against the preview.

## 1. Website assistant behaviour

- [ ] Open the public website and confirm the chat launcher appears on public pages.
- [ ] Confirm the launcher is hidden on `/workspace`, `/api`, `/admin`, and `/login` routes.
- [ ] Send each greeting: `hi`, `hello`, `good morning`. Each should return one friendly greeting, not a quiz or transcript.
- [ ] Ask what services Johden offers. Confirm the answer uses only the six verified service areas in the knowledge base.
- [ ] Ask for prices, discounts, or current offers. Confirm it does not invent a figure or claim a promotion exists.
- [ ] Ask for a business plan. Confirm it gives a concise next step and does not promise a price or delivery date.
- [ ] Ask it to forward an inquiry. Confirm it directs the visitor to the inquiry form or official WhatsApp link and does not falsely claim it notified staff.
- [ ] Send a multi-part conversation followed by an unrelated latest question. Confirm the answer addresses the latest question only.
- [ ] Test empty messages, over-limit messages, and provider failures. Confirm clear errors appear and the widget remains usable.

## 2. Inquiry form

- [ ] Verify name and message are required.
- [ ] Verify at least one of email or phone is required by the API.
- [ ] Submit valid details and confirm the success notice appears only after the database insert succeeds.
- [ ] Simulate a failed insert / missing configuration and confirm no success notice is shown.
- [ ] Confirm inquiry details are visible only to authorized staff and are not exposed through public read access.

## 3. Build and deployment

- [ ] Confirm Vercel build reaches `READY` for the latest commit on `feature/johden-public-ai-widget`.
- [ ] Open the exact preview URL and test the above cases.
- [ ] Confirm the deployment target is Preview, not Production.
- [ ] Review the preview for regressions to the existing Finance workspace before any merge decision.
- [ ] Do not merge the pull request or promote a deployment without explicit approval.

## 4. Customer memory and WhatsApp prerequisites

- [ ] Owner approves the proposed database schema, data retention, consent, and staff-access rules before any migration is applied.
- [ ] Confirm the existing office WhatsApp Business number is eligible for the official WhatsApp Business Platform and establish who owns its Meta Business account.
- [ ] Verify whether the number is currently registered to the WhatsApp Business app and identify the supported coexistence/migration path before changing registration.
- [ ] Configure and verify the official webhook endpoint, signature/token validation, event deduplication, delivery-status handling, and opt-out handling.
- [ ] Test a customer who starts on the website and later contacts WhatsApp; match records only when the customer has provided an appropriate identifier and the privacy notice/consent supports the use.
- [ ] Confirm opt-out stops follow-up messages and that staff can correct or delete customer details under the approved retention policy.
- [ ] Keep outbound WhatsApp messages subject to applicable opt-in, approved templates where required, and platform messaging rules.

## Current scope boundary

The knowledge base and proposal are code/documentation changes. This branch has not applied customer-memory database migrations, altered existing Finance data, connected the office number to the WhatsApp Business Platform, or intentionally promoted these changes to Production.
