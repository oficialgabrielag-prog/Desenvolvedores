
-- Make facility activation and verification review atomic.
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
  ) then raise exception 'forbidden'; end if;
  if p_status not in ('active','suspended') then raise exception 'invalid status'; end if;
  if p_status = 'active' and not exists (
    select 1 from private.health_facility_verification v
    where v.facility_id = p_facility_id
      and v.review_status = 'pending'
      and nullif(btrim(v.document_storage_path), '') is not null
  ) then raise exception 'facility_document_required'; end if;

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
    if not found then raise exception 'facility_verification_not_pending'; end if;
  end if;
  return true;
end;
$function$;
revoke all on function public.medlink_admin_set_facility_status(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.medlink_admin_set_facility_status(uuid,text,uuid) to service_role;
