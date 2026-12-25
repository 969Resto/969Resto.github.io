alter table public.riwayat_keuangan
  add column if not exists owner_label text not null default 'Owner',
  add column if not exists kelompok_label text not null default 'Kelompok';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.riwayat_keuangan'::regclass
      and conname = 'riwayat_keuangan_owner_label_check'
  ) then
    alter table public.riwayat_keuangan
      add constraint riwayat_keuangan_owner_label_check check (char_length(btrim(owner_label)) between 1 and 50);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.riwayat_keuangan'::regclass
      and conname = 'riwayat_keuangan_kelompok_label_check'
  ) then
    alter table public.riwayat_keuangan
      add constraint riwayat_keuangan_kelompok_label_check check (char_length(btrim(kelompok_label)) between 1 and 50);
  end if;
end;
$$;
