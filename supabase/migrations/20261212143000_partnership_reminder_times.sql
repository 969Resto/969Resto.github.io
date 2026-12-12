alter table public.restaurant_partnerships
  add column if not exists reminder_times time[] not null default '{}'::time[],
  add column if not exists reminder_last_sent_times text[] not null default '{}'::text[];

update public.restaurant_partnerships
set reminder_times = array[reminder_time]
where reminder_enabled = true
  and reminder_time is not null
  and cardinality(reminder_times) = 0;

alter table public.restaurant_partnerships
  drop constraint if exists restaurant_partnerships_reminder_schedule_check;

alter table public.restaurant_partnerships
  add constraint restaurant_partnerships_reminder_schedule_check
  check (
    not reminder_enabled
    or (
      (reminder_time is not null)
      or (cardinality(reminder_times) > 0)
    )
  );
