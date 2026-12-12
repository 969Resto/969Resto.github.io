alter table public.restaurant_partnerships
  add column if not exists reminder_enabled boolean not null default false,
  add column if not exists reminder_time time,
  add column if not exists reminder_last_sent_on date;

alter table public.restaurant_partnerships
  drop constraint if exists restaurant_partnerships_reminder_schedule_check;

alter table public.restaurant_partnerships
  add constraint restaurant_partnerships_reminder_schedule_check
  check (not reminder_enabled or reminder_time is not null);

create index if not exists restaurant_partnerships_reminder_schedule_idx
  on public.restaurant_partnerships (reminder_time, ends_on)
  where reminder_enabled = true and status = 'active';
