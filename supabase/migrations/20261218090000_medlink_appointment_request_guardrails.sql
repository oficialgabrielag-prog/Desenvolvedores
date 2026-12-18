create or replace function public.medlink_guard_appointment_request()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    if new.patient_id is distinct from auth.uid() then
      raise exception 'patient_identity_mismatch' using errcode = '42501';
    end if;
    if new.status <> 'pending' then
      raise exception 'new_appointment_must_be_pending' using errcode = '23514';
    end if;
    if new.requested_at < now() + interval '15 minutes' then
      raise exception 'appointment_must_be_at_least_15_minutes_ahead' using errcode = '23514';
    end if;
    if new.facility_id is not null and not exists (
      select 1 from public.health_facilities f
      where f.id = new.facility_id and f.status = 'active' and f.verified_at is not null
    ) then
      raise exception 'facility_not_verified_or_active' using errcode = '23514';
    end if;
    if new.professional_id is not null and not exists (
      select 1 from public.health_professionals p
      where p.id = new.professional_id and p.status = 'active' and p.verified_at is not null
    ) then
      raise exception 'professional_not_verified_or_active' using errcode = '23514';
    end if;
    return new;
  end if;

  if auth.uid() is not null then
    if old.patient_id is distinct from auth.uid()
      or new.patient_id is distinct from old.patient_id
      or new.facility_id is distinct from old.facility_id
      or new.professional_id is distinct from old.professional_id
      or new.requested_at is distinct from old.requested_at
      or new.reason is distinct from old.reason
      or old.status <> 'pending'
      or new.status <> 'cancelled'
    then
      raise exception 'patients_may_only_cancel_own_pending_requests' using errcode = '42501';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$function$;

drop trigger if exists medlink_guard_appointment_request on public.appointment_requests;
create trigger medlink_guard_appointment_request
before insert or update on public.appointment_requests
for each row execute function public.medlink_guard_appointment_request();

revoke all on function public.medlink_guard_appointment_request() from public, anon, authenticated;
grant execute on function public.medlink_guard_appointment_request() to authenticated, service_role;
