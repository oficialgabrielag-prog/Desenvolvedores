create or replace function public.medlink_admin_dashboard(p_admin_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare result jsonb;
begin
  if not exists (
    select 1 from private.medlink_admins a
    where a.user_id = p_admin_id and a.is_active
  ) then
    raise exception 'forbidden';
  end if;

  select jsonb_build_object(
    'pending_professionals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'professional_id', v.professional_id,
        'full_name', p.full_name,
        'professional_type', p.professional_type,
        'specialty', p.specialty,
        'province', p.province,
        'municipality', p.municipality,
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
        'id', f.id,
        'name', f.name,
        'facility_type', f.facility_type,
        'province', f.province,
        'municipality', f.municipality,
        'address', f.address,
        'phone', f.phone,
        'created_at', f.created_at
      ) order by f.created_at desc)
      from public.health_facilities f
      where f.status = 'pending'
    ), '[]'::jsonb),
    'pending_appointments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'facility_id', a.facility_id,
        'professional_id', a.professional_id,
        'requested_at', a.requested_at,
        'status', a.status,
        'created_at', a.created_at
      ) order by a.requested_at asc)
      from public.appointment_requests a
      where a.status = 'pending'
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$function$;

revoke all on function public.medlink_admin_dashboard(uuid) from public, anon, authenticated;
grant execute on function public.medlink_admin_dashboard(uuid) to service_role;
