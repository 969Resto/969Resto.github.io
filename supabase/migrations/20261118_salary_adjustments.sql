alter table public.salary_allocation_settings
  add column if not exists adjustment_data jsonb not null default '{}'::jsonb;

alter table public.salary_allocation_history
  add column if not exists adjustment_data jsonb not null default '{}'::jsonb;
