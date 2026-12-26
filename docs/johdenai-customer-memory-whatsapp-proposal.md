# JohdenAI Customer Memory and WhatsApp Integration — Proposal

Status: the five-table database foundation and least-privilege grant hardening were applied to the JBCS Website Supabase project on 2026-12-26 after explicit owner approval. API integration, consent flows, follow-up UI, and WhatsApp integration are not yet implemented. No Finance tables or records were changed.

## Goals
- Use one customer profile across the public website chat and official WhatsApp Business Platform.
- Persist consented conversation history and useful lead details.
- Resume a conversation only when identity can be matched reliably.
- Provide staff with a follow-up queue and a clear next action.
- Keep this work on `feature/johden-public-ai-widget`; do not merge or deploy to production as part of this work.
- Do not change existing Finance tables or workflows.

## Proposed data model

### `website_agent_customers`
- `id` UUID primary key
- `display_name` text, required
- `email_normalized` text, nullable
- `phone_e164` text, nullable
- `preferred_channel` text: website / whatsapp / email
- `memory_consent_at` timestamptz, nullable
- `marketing_consent_at` timestamptz, nullable
- `consent_source` text, nullable
- `created_at`, `updated_at` timestamptz
- Do not match customers on name alone. Verified phone/email identifiers should be unique only after deciding how shared family/business contacts are handled.

### `website_agent_conversations`
- `id` UUID primary key
- `customer_id` UUID foreign key
- `channel` text: website / whatsapp
- `external_conversation_id` text, nullable
- `status` text: open / awaiting_customer / awaiting_staff / closed
- `started_at`, `last_message_at`, `created_at`, `updated_at` timestamptz

### `website_agent_messages`
- `id` UUID primary key
- `conversation_id` UUID foreign key
- `direction` text: inbound / outbound
- `sender_type` text: customer / assistant / staff / system
- `content` text with a sensible maximum length
- `provider_message_id` text, nullable
- `delivery_status` text, nullable
- `created_at` timestamptz
- Avoid storing payment details, passwords, or unrelated sensitive information.

### `website_agent_leads`
- `id` UUID primary key
- `customer_id` UUID foreign key
- `service_interest` text, nullable
- `business_name` text, nullable
- `requirements_summary` text, nullable
- `status` text: new / qualified / awaiting_response / in_progress / converted / closed
- `assigned_to` UUID or staff identifier, nullable
- `next_follow_up_at` timestamptz, nullable
- `last_contact_at` timestamptz, nullable
- `created_at`, `updated_at` timestamptz

### `website_agent_channel_identities`
- `id` UUID primary key
- `customer_id` UUID foreign key
- `channel` text: website / whatsapp
- `identity_hash` text or provider-scoped identifier
- `verified_at` timestamptz, nullable
- `created_at` timestamptz
- Keep raw visitor tokens and provider credentials out of logs. A website browser identifier must not by itself be treated as verified real-world identity.

## Security and privacy requirements
- Enable Row Level Security on every new table.
- Public visitors must never be able to read arbitrary customer profiles or message history.
- Use a server-only secret or a narrowly scoped server-side mechanism for protected reads/writes. Never expose a Supabase service-role key in browser code.
- The existing inquiry form must keep working. Do not loosen its RLS policy to enable customer memory.
- Explain what is remembered and ask for consent before persistent conversation memory or marketing follow-up.
- Provide a way to stop future memory/marketing use and a retention/deletion policy.
- Keep WhatsApp service messages and marketing messages separate. Marketing requires appropriate opt-in.
- Respect the WhatsApp Business Platform conversation window and approved-template requirements for business-initiated messages.
- Validate webhook signatures and deduplicate provider webhook retries.

## Integration sequence
1. Approve the data model and retention/consent policy.
2. The reviewed SQL migration and RLS/privilege safeguards have been applied after explicit owner approval; keep application-layer consent enforcement and server-only access as required follow-up work.
3. Add server-side APIs for profile resolution, conversation retrieval, message persistence, consent, and follow-up tasks.
4. Add the website widget's opt-in memory and returning-visitor flow.
5. Verify the existing office WhatsApp number's eligibility and current app setup with Meta before any number migration or coexistence configuration.
6. Implement signed webhooks and send/receive messaging through the official WhatsApp Business Platform.
7. Test on preview with synthetic data; verify customer matching, opt-out, RLS, webhook retries, and inquiry form behavior.
8. Migration approval was granted and the schema was applied. Obtain separate explicit approval before merging or deploying to production.

## Current approved knowledge base
The public knowledge base is maintained in `lib/johden-knowledge-base.ts`. Only owner-confirmed services, policies, pricing, offers, and contact details should be added.
