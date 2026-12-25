alter table public.restaurant_financial_summaries
  add column if not exists owner_label text not null default 'Owner',
  add column if not exists kelompok_label text not null default 'Kelompok';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.restaurant_financial_summaries'::regclass
      and conname = 'restaurant_financial_summaries_owner_label_check'
  ) then
    alter table public.restaurant_financial_summaries
      add constraint restaurant_financial_summaries_owner_label_check check (char_length(btrim(owner_label)) between 1 and 50);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.restaurant_financial_summaries'::regclass
      and conname = 'restaurant_financial_summaries_kelompok_label_check'
  ) then
    alter table public.restaurant_financial_summaries
      add constraint restaurant_financial_summaries_kelompok_label_check check (char_length(btrim(kelompok_label)) between 1 and 50);
  end if;
end;
$$;
