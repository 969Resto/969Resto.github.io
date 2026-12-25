alter table public.riwayat_keuangan
  add column if not exists kelompok numeric(18, 2) not null default 0,
  add column if not exists operasional_percent numeric(5, 2) not null default 60,
  add column if not exists owner_percent numeric(5, 2) not null default 40,
  add column if not exists kelompok_percent numeric(5, 2) not null default 0,
  add column if not exists allocation_version smallint not null default 0;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.riwayat_keuangan'::regclass
      and conname = 'riwayat_keuangan_kelompok_nonnegative_check'
  ) then
    alter table public.riwayat_keuangan
      add constraint riwayat_keuangan_kelompok_nonnegative_check check (kelompok >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.riwayat_keuangan'::regclass
      and conname = 'riwayat_keuangan_allocation_percentages_check'
  ) then
    alter table public.riwayat_keuangan
      add constraint riwayat_keuangan_allocation_percentages_check check (
        operasional_percent between 0 and 100
        and owner_percent between 0 and 100
        and kelompok_percent between 0 and 100
        and operasional_percent + owner_percent + kelompok_percent = 100
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.riwayat_keuangan'::regclass
      and conname = 'riwayat_keuangan_allocation_version_check'
  ) then
    alter table public.riwayat_keuangan
      add constraint riwayat_keuangan_allocation_version_check check (allocation_version in (0, 1));
  end if;
end;
$$;
