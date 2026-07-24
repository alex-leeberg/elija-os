-- Migration A: extend future_timeline_items for reminder semantics
alter table public.future_timeline_items
  add column if not exists recipient_user_ids uuid[] not null default '{}',
  add column if not exists channel text not null default 'web',
  add column if not exists repeat_until_done boolean not null default false,
  add column if not exists snooze_count integer not null default 0,
  add column if not exists last_fired_at timestamptz,
  add column if not exists source text not null default 'web';

-- Drop old constraints if they exist, recreate with expanded values
do $$ begin
  if exists (select 1 from pg_constraint where conname = 'future_items_channel_check') then
    alter table public.future_timeline_items drop constraint future_items_channel_check;
  end if;
  if exists (select 1 from pg_constraint where conname = 'future_items_source_check') then
    alter table public.future_timeline_items drop constraint future_items_source_check;
  end if;
end $$;

alter table public.future_timeline_items
  add constraint future_items_channel_check check (channel in ('sms','web','both')),
  add constraint future_items_source_check  check (source in ('web','sms','agent','daily_log','health_ingest'));

create index if not exists idx_future_items_due_fire
  on public.future_timeline_items (due_date, due_time)
  where is_deleted = false
    and status in ('pending','in_progress')
    and kind = 'reminder';

-- Migration B: outbound message log (for snooze context + audit)
create table if not exists public.outbound_messages (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null,
  user_id uuid,
  phone_e164 text,
  channel text not null check (channel in ('sms','web')),
  body text not null,
  related_reminder_id uuid references public.future_timeline_items(id) on delete set null,
  twilio_sid text,
  sent_at timestamptz not null default now()
);
create index if not exists outbound_messages_phone_sent_idx
  on public.outbound_messages (phone_e164, sent_at desc);
create index if not exists outbound_messages_family_sent_idx
  on public.outbound_messages (family_id, sent_at desc);

alter table public.outbound_messages enable row level security;

drop policy if exists "Family members can read outbound messages" on public.outbound_messages;
create policy "Family members can read outbound messages"
  on public.outbound_messages for select to authenticated
  using (can_manage_family(family_id));

-- family_settings: ensure timezone column exists with Europe/Berlin default
alter table public.family_settings
  add column if not exists timezone text not null default 'Europe/Berlin';
