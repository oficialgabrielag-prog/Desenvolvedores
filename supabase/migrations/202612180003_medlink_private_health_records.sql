create table if not exists public.health_records (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  record_type text not null
    check (record_type in ('consultation','exam','vaccination','medication','allergy','condition','other')),
  title text not null check (char_length(btrim(title)) between 2 and 160),
  details text null check (details is null or char_length(details) <= 4000),
  recorded_on date not null default current_date,
  facility_id uuid null references public.health_facilities(id) on delete set null,
  professional_id uuid null references public.health_professionals(id) on delete set null,
  verification_status text not null default 'self_reported'
    check (verification_status in ('self_reported','verified')),
  verified_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint health_records_verification_consistency
    check (
      (verification_status = 'self_reported' and verified_at is null)
      or (verification_status = 'verified' and verified_at is not null)
    )
);

create index if not exists health_records_patient_date_idx
  on public.health_records (patient_id, recorded_on desc, created_at desc);
create index if not exists health_records_facility_id_idx
  on public.health_records (facility_id)
  where facility_id is not null;
create index if not exists health_records_professional_id_idx
  on public.health_records (professional_id)
  where professional_id is not null;

alter table public.health_records enable row level security;
revoke all on table public.health_records from public, anon, authenticated;
grant select, delete on table public.health_records to authenticated;
grant insert (patient_id, record_type, title, details, recorded_on, facility_id, professional_id)
  on public.health_records to authenticated;
grant update (record_type, title, details, recorded_on, facility_id, professional_id)
  on public.health_records to authenticated;

create policy health_records_patient_read
  on public.health_records for select to authenticated
  using ((select auth.uid()) = patient_id);

create policy health_records_patient_create
  on public.health_records for insert to authenticated
  with check (
    (select auth.uid()) = patient_id
    and verification_status = 'self_reported'
    and verified_at is null
  );

create policy health_records_patient_update
  on public.health_records for update to authenticated
  using (
    (select auth.uid()) = patient_id
    and verification_status = 'self_reported'
    and verified_at is null
  )
  with check (
    (select auth.uid()) = patient_id
    and verification_status = 'self_reported'
    and verified_at is null
  );

create policy health_records_patient_delete
  on public.health_records for delete to authenticated
  using (
    (select auth.uid()) = patient_id
    and verification_status = 'self_reported'
    and verified_at is null
  );

create or replace function public.set_medlink_health_record_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_medlink_health_record_updated_at() from public, anon, authenticated;
create trigger set_medlink_health_record_updated_at_before_update
  before update on public.health_records
  for each row execute function public.set_medlink_health_record_updated_at();