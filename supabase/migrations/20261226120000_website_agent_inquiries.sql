-- Public visitors may submit inquiries, but cannot read or modify them.
create table if not exists public.website_agent_inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  email text null check (email is null or char_length(email) <= 200),
  phone text null check (phone is null or char_length(phone) <= 60),
  message text not null check (char_length(message) between 5 and 4000),
  source text not null default 'johden.com website chat',
  status text not null default 'new' check (status in ('new', 'in_progress', 'resolved')),
  created_at timestamptz not null default now(),
  constraint website_agent_inquiries_contact_required check (email is not null or phone is not null)
);
alter table public.website_agent_inquiries enable row level security;
drop policy if exists "Visitors can submit website agent inquiries" on public.website_agent_inquiries;
create policy "Visitors can submit website agent inquiries" on public.website_agent_inquiries for insert to anon, authenticated
with check (char_length(name) between 1 and 120 and char_length(message) between 5 and 4000 and (email is not null or phone is not null) and status = 'new');
grant insert on public.website_agent_inquiries to anon, authenticated;
