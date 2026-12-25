alter table public.restaurant_financial_summaries
  add column if not exists kelompok_15 numeric(18, 2) not null default 0,
  add column if not exists operasional_percent numeric(5, 2) not null default 60,
  add column if not exists owner_percent numeric(5, 2) not null default 40,
  add column if not exists kelompok_percent numeric(5, 2) not null default 0;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.restaurant_financial_summaries'::regclass
      and conname = 'restaurant_financial_summaries_kelompok_15_check'
  ) then
    alter table public.restaurant_financial_summaries
      add constraint restaurant_financial_summaries_kelompok_15_check check (kelompok_15 >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.restaurant_financial_summaries'::regclass
      and conname = 'restaurant_financial_summaries_allocation_percentages_check'
  ) then
    alter table public.restaurant_financial_summaries
      add constraint restaurant_financial_summaries_allocation_percentages_check check (
        operasional_percent between 0 and 100
        and owner_percent between 0 and 100
        and kelompok_percent between 0 and 100
        and operasional_percent + owner_percent + kelompok_percent = 100
      );
  end if;
end;
$$;
