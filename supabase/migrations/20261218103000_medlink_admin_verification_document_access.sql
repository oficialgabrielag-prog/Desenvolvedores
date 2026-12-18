create or replace function public.medlink_admin_verification_document_path(
  p_document_kind text, p_document_id uuid, p_admin_id uuid
) returns text
language plpgsql security definer set search_path = ''
as $function$
declare result text;
begin
  if not exists (select 1 from private.medlink_admins a where a.user_id=p_admin_id and a.is_active) then raise exception 'forbidden'; end if;
  if p_document_kind='professional' then
    select v.document_storage_path into result from private.health_professional_verification v where v.professional_id=p_document_id and v.review_status='pending';
  elsif p_document_kind='facility' then
    select v.document_storage_path into result from private.health_facility_verification v where v.facility_id=p_document_id and v.review_status='pending';
  else raise exception 'invalid_document_kind'; end if;
  return result;
end;
$function$;
revoke all on function public.medlink_admin_verification_document_path(text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.medlink_admin_verification_document_path(text,uuid,uuid) to service_role;
