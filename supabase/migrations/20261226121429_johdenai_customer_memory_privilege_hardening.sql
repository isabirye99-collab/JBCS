-- Restrict new JohdenAI tables to the server-side service role's CRUD needs.
begin;
revoke references, trigger, truncate on table
  public.website_agent_customers,
  public.website_agent_conversations,
  public.website_agent_messages,
  public.website_agent_leads,
  public.website_agent_channel_identities
from service_role;
grant select, insert, update, delete on table
  public.website_agent_customers,
  public.website_agent_conversations,
  public.website_agent_messages,
  public.website_agent_leads,
  public.website_agent_channel_identities
to service_role;
commit;
