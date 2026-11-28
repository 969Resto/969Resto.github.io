alter table public.salary_allocation_settings
  add column if not exists duty_hours_data jsonb,
  add column if not exists contribution_weights jsonb,
  add column if not exists period_date date;

alter table public.salary_allocation_history
  add column if not exists duty_hours_data jsonb,
  add column if not exists contribution_weights jsonb,
  add column if not exists period_date date;

notify pgrst, 'reload schema';
