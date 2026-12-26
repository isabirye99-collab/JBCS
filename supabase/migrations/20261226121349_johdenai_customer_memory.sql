-- JohdenAI customer memory foundation.
-- Scope: create only five new website-agent tables. No existing tables are altered.
-- Protected records are server-only: RLS is enabled and browser roles receive no table privileges.

begin;

create table public.website_agent_customers (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 120),
  email_normalized text null check (
    email_normalized is null
    or (char_length(email_normalized) between 3 and 320 and email_normalized = lower(btrim(email_normalized)))
  ),
  phone_e164 text null check (phone_e164 is null or char_length(phone_e164) between 7 and 20),
  preferred_channel text null check (preferred_channel is null or preferred_channel in ('website', 'whatsapp', 'email')),
  memory_consent_at timestamptz null,
  marketing_consent_at timestamptz null,
  consent_source text null check (consent_source is null or char_length(consent_source) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.website_agent_conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.website_agent_customers(id) on delete cascade,
  channel text not null check (channel in ('website', 'whatsapp')),
  external_conversation_id text null check (
    external_conversation_id is null or char_length(external_conversation_id) between 1 and 255
  ),
  status text not null default 'open'
    check (status in ('open', 'awaiting_customer', 'awaiting_staff', 'closed')),
  started_at timestamptz not null default now(),
  last_message_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index website_agent_conversations_external_id_uidx
  on public.website_agent_conversations (channel, external_conversation_id)
  where external_conversation_id is not null;

create index website_agent_conversations_customer_last_message_idx
  on public.website_agent_conversations (customer_id, last_message_at desc);

create table public.website_agent_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.website_agent_conversations(id) on delete cascade,
  direction text not null check (direction in ('inbound', 'outbound')),
  sender_type text not null check (sender_type in ('customer', 'assistant', 'staff', 'system')),
  content text not null check (char_length(content) between 1 and 8000),
  provider_message_id text null check (
    provider_message_id is null or char_length(provider_message_id) between 1 and 255
  ),
  delivery_status text null check (delivery_status is null or char_length(delivery_status) <= 64),
  created_at timestamptz not null default now()
);

create unique index website_agent_messages_provider_id_uidx
  on public.website_agent_messages (conversation_id, provider_message_id)
  where provider_message_id is not null;

create index website_agent_messages_conversation_created_idx
  on public.website_agent_messages (conversation_id, created_at);

create table public.website_agent_leads (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.website_agent_customers(id) on delete cascade,
  service_interest text null check (service_interest is null or char_length(service_interest) <= 160),
  business_name text null check (business_name is null or char_length(business_name) <= 200),
  requirements_summary text null check (
    requirements_summary is null or char_length(requirements_summary) <= 4000
  ),
  status text not null default 'new'
    check (status in ('new', 'qualified', 'awaiting_response', 'in_progress', 'converted', 'closed')),
  assigned_to text null check (assigned_to is null or char_length(assigned_to) <= 255),
  next_follow_up_at timestamptz null,
  last_contact_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index website_agent_leads_status_followup_idx
  on public.website_agent_leads (status, next_follow_up_at);

create index website_agent_leads_customer_idx
  on public.website_agent_leads (customer_id);

create table public.website_agent_channel_identities (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.website_agent_customers(id) on delete cascade,
  channel text not null check (channel in ('website', 'whatsapp')),
  identity_hash text not null check (char_length(identity_hash) between 16 and 255),
  verified_at timestamptz null,
  created_at timestamptz not null default now(),
  constraint website_agent_channel_identities_channel_hash_key unique (channel, identity_hash)
);

create index website_agent_channel_identities_customer_idx
  on public.website_agent_channel_identities (customer_id);

-- No public or authenticated policies are created. Server-side code must use a secret
-- service-role client and must enforce consent before reading/writing persistent memory.
alter table public.website_agent_customers enable row level security;
alter table public.website_agent_conversations enable row level security;
alter table public.website_agent_messages enable row level security;
alter table public.website_agent_leads enable row level security;
alter table public.website_agent_channel_identities enable row level security;

revoke all privileges on table
  public.website_agent_customers,
  public.website_agent_conversations,
  public.website_agent_messages,
  public.website_agent_leads,
  public.website_agent_channel_identities
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.website_agent_customers,
  public.website_agent_conversations,
  public.website_agent_messages,
  public.website_agent_leads,
  public.website_agent_channel_identities
to service_role;

commit;
