-- Require documentary evidence before a health facility can be activated.
create table if not exists private.health_facility_verification (
  facility_id uuid primary key references public.health_facilities(id) on delete cascade,
  submitted_by uuid null references auth.users(id) on delete set null,
  credential_type text not null check (char_length(btrim(credential_type)) between 2 and 120),
  registration_number text null,
  document_storage_path text null,
  submitted_at timestamptz not null default now(),
  reviewed_by uuid null references auth.users(id) on delete set null,
  reviewed_at timestamptz null,
  review_status text not null default 'pending' check (review_status in ('pending','approved','rejected')),
  internal_notes text null
);
alter table private.health_facility_verification enable row level security;
revoke all on table private.health_facility_verification from public, anon, authenticated;
grant all on table private.health_facility_verification to service_role;

create or replace function public.medlink_admin_set_facility_status(
  p_facility_id uuid,
  p_status text,
  p_reviewer_id uuid
) returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not exists (
    select 1 from private.medlink_admins a
    where a.user_id = p_reviewer_id and a.is_active
  ) then
    raise exception 'forbidden';
  end if;
  if p_status not in ('active','suspended') then
    raise exception 'invalid status';
  end if;
  if p_status = 'active' and not exists (
    select 1 from private.health_facility_verification v
    where v.facility_id = p_facility_id
      and v.review_status = 'pending'
      and nullif(btrim(v.document_storage_path), '') is not null
  ) then
    raise exception 'facility_document_required';
  end if;

  update public.health_facilities
    set status = p_status,
        verified_at = case when p_status = 'active' then now() else null end,
        updated_at = now()
    where id = p_facility_id and status = 'pending';
  if not found then return false; end if;

  if p_status = 'active' then
    update private.health_facility_verification
      set review_status = 'approved', reviewed_by = p_reviewer_id, reviewed_at = now()
      where facility_id = p_facility_id and review_status = 'pending';
    if not found then
      raise exception 'facility_verification_not_pending';
    end if;
  end if;
  return true;
end;
$function$;
revoke all on function public.medlink_admin_set_facility_status(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.medlink_admin_set_facility_status(uuid,text,uuid) to service_role;

create or replace function public.medlink_admin_dashboard(p_admin_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare result jsonb;
begin
  if not exists (
    select 1 from private.medlink_admins a
    where a.user_id = p_admin_id and a.is_active
  ) then raise exception 'forbidden'; end if;

  select jsonb_build_object(
    'pending_professionals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'professional_id', v.professional_id, 'full_name', p.full_name,
        'professional_type', p.professional_type, 'specialty', p.specialty,
        'province', p.province, 'municipality', p.municipality,
        'credential_type', v.credential_type,
        'registration_number', v.professional_registration_number,
        'document_storage_path', v.document_storage_path,
        'submitted_at', v.submitted_at
      ) order by v.submitted_at desc)
      from private.health_professional_verification v
      join public.health_professionals p on p.id = v.professional_id
      where v.review_status = 'pending'
    ), '[]'::jsonb),
    'pending_facilities', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'name', f.name, 'facility_type', f.facility_type,
        'province', f.province, 'municipality', f.municipality,
        'address', f.address, 'phone', f.phone,
        'document_storage_path', v.document_storage_path,
        'credential_type', v.credential_type,
        'registration_number', v.registration_number,
        'created_at', f.created_at
      ) order by f.created_at desc)
      from public.health_facilities f
      left join private.health_facility_verification v
        on v.facility_id = f.id and v.review_status = 'pending'
      where f.status = 'pending'
    ), '[]'::jsonb),
    'pending_appointments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'facility_id', a.facility_id,
        'professional_id', a.professional_id,
        'requested_at', a.requested_at, 'status', a.status,
        'created_at', a.created_at
      ) order by a.requested_at asc)
      from public.appointment_requests a where a.status = 'pending'
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$function$;
revoke all on function public.medlink_admin_dashboard(uuid) from public, anon, authenticated;
grant execute on function public.medlink_admin_dashboard(uuid) to service_role;
