alter table crm.leads
    add column if not exists feedback text,
    add column if not exists follow_up_status text not null default 'Pending',
    add column if not exists amount_paid numeric(14,2) not null default 0;

  create index if not exists leads_follow_up_status_idx
    on crm.leads (follow_up_status);;
