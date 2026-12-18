create table if not exists public.appointment_requests (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  facility_id uuid null references public.health_facilities(id) on delete set null,
  professional_id uuid null references public.health_professionals(id) on delete set null,
  requested_at timestamptz not null,
  reason text null check (reason is null or char_length(btrim(reason)) <= 500),
  status text not null default 'pending'
    check (status in ('pending','cancelled','confirmed','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appointment_requests_one_provider_target
    check (num_nonnulls(facility_id, professional_id) = 1)
);

create index if not exists appointment_requests_patient_created_idx
  on public.appointment_requests (patient_id, created_at desc);
create index if not exists appointment_requests_pending_date_idx
  on public.appointment_requests (requested_at)
  where status = 'pending';

alter table public.appointment_requests enable row level security;
revoke all on table public.appointment_requests from public, anon, authenticated;
grant select, insert on table public.appointment_requests to authenticated;
grant update (status) on table public.appointment_requests to authenticated;

create policy appointment_requests_patient_read
  on public.appointment_requests for select to authenticated
  using ((select auth.uid()) = patient_id);

create policy appointment_requests_patient_create
  on public.appointment_requests for insert to authenticated
  with check (
    (select auth.uid()) = patient_id
    and status = 'pending'
  );

create policy appointment_requests_patient_cancel
  on public.appointment_requests for update to authenticated
  using ((select auth.uid()) = patient_id and status = 'pending')
  with check ((select auth.uid()) = patient_id and status = 'cancelled');

create or replace function public.validate_medlink_appointment_request()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.requested_at <= now() + interval '15 minutes' then
    raise exception 'A data e hora devem estar pelo menos 15 minutos no futuro.';
  end if;

  if new.facility_id is not null and not exists (
    select 1 from public.health_facilities f
    where f.id = new.facility_id
      and f.status = 'active'
      and f.verified_at is not null
  ) then
    raise exception 'A unidade de saúde não está activa ou verificada.';
  end if;

  if new.professional_id is not null and not exists (
    select 1 from public.health_professionals p
    where p.id = new.professional_id
      and p.status = 'active'
      and p.verified_at is not null
  ) then
    raise exception 'O profissional não está activo ou verificado.';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_medlink_appointment_request() from public, anon, authenticated;
create trigger validate_medlink_appointment_request_before_insert
  before insert on public.appointment_requests
  for each row execute function public.validate_medlink_appointment_request();

create or replace function public.set_medlink_appointment_request_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_medlink_appointment_request_updated_at() from public, anon, authenticated;
create trigger set_medlink_appointment_request_updated_at_before_update
  before update on public.appointment_requests
  for each row execute function public.set_medlink_appointment_request_updated_at();