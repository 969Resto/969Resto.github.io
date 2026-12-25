alter table public.riwayat_keuangan
  drop constraint if exists riwayat_keuangan_allocation_version_check;

alter table public.riwayat_keuangan
  add constraint riwayat_keuangan_allocation_version_check check (allocation_version in (0, 1, 2));
