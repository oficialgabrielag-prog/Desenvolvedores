create table if not exists public.health_professionals (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) between 3 and 160),
  professional_type text not null check (
    professional_type in ('doctor','nurse','dentist','pharmacist','psychologist','physiotherapist','midwife','other')
  ),
  specialty text not null check (char_length(btrim(specialty)) between 2 and 120),
  province text not null check (char_length(btrim(province)) between 2 and 100),
  municipality text not null check (char_length(btrim(municipality)) between 2 and 100),
  facility_id uuid null references public.health_facilities(id) on delete set null,
  public_phone text null,
  public_whatsapp text null,
  consultation_mode text not null default 'in_person'
    check (consultation_mode in ('in_person','online','both')),
  about text null check (about is null or char_length(about) <= 600),
  status text not null default 'pending'
    check (status in ('pending','active','suspended')),
  verified_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists health_professionals_public_directory_idx
  on public.health_professionals (status, verified_at, professional_type, province, municipality);
create index if not exists health_professionals_specialty_search_idx
  on public.health_professionals using btree (specialty);

alter table public.health_professionals enable row level security;
drop policy if exists health_professionals_verified_public_read on public.health_professionals;
create policy health_professionals_verified_public_read
  on public.health_professionals for select to anon, authenticated
  using (status = 'active' and verified_at is not null);
revoke all on table public.health_professionals from public, anon, authenticated;
grant select on table public.health_professionals to anon, authenticated;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table if not exists private.health_professional_verification (
  professional_id uuid primary key references public.health_professionals(id) on delete cascade,
  submitted_by uuid null references auth.users(id) on delete set null,
  credential_type text not null check (char_length(btrim(credential_type)) between 2 and 100),
  professional_registration_number text null,
  document_storage_path text null,
  submitted_at timestamptz not null default now(),
  reviewed_by uuid null references auth.users(id) on delete set null,
  reviewed_at timestamptz null,
  review_status text not null default 'pending' check (review_status in ('pending','approved','rejected')),
  internal_notes text null
);

alter table private.health_professional_verification enable row level security;
revoke all on table private.health_professional_verification from public, anon, authenticated;
grant all on table private.health_professional_verification to service_role;
