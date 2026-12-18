create or replace function public.medlink_admin_review_professional(p_professional_id uuid,p_decision text,p_reviewer_id uuid,p_internal_notes text default null)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from private.medlink_admins a where a.user_id=p_reviewer_id and a.is_active) then raise exception 'forbidden'; end if;
 if p_decision not in ('approved','rejected') then raise exception 'invalid decision'; end if;
 if p_decision='approved' and not exists(select 1 from private.health_professional_verification v where v.professional_id=p_professional_id and v.review_status='pending' and nullif(btrim(v.document_storage_path),'') is not null) then raise exception 'credential_document_required'; end if;
 update private.health_professional_verification set review_status=p_decision,reviewed_by=p_reviewer_id,reviewed_at=now(),internal_notes=left(p_internal_notes,1000) where professional_id=p_professional_id and review_status='pending';
 if not found then return false; end if;
 update public.health_professionals set status=case when p_decision='approved' then 'active' else 'suspended' end,verified_at=case when p_decision='approved' then now() else null end,updated_at=now() where id=p_professional_id;
 return true;
end; $$;
revoke all on function public.medlink_admin_review_professional(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.medlink_admin_review_professional(uuid,text,uuid,text) to service_role;