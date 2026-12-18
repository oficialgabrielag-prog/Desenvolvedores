create or replace function public.medlink_admin_dashboard(p_admin_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not exists(select 1 from private.medlink_admins a where a.user_id=p_admin_id and a.is_active) then raise exception 'forbidden'; end if;
 select jsonb_build_object(
 'pending_professionals',coalesce((select jsonb_agg(jsonb_build_object('professional_id',v.professional_id,'full_name',p.full_name,'professional_type',p.professional_type,'specialty',p.specialty,'province',p.province,'municipality',p.municipality,'credential_type',v.credential_type,'registration_number',v.professional_registration_number,'document_storage_path',v.document_storage_path,'submitted_at',v.submitted_at) order by v.submitted_at desc) from private.health_professional_verification v join public.health_professionals p on p.id=v.professional_id where v.review_status='pending'),'[]'::jsonb),
 'pending_facilities',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'name',f.name,'facility_type',f.facility_type,'province',f.province,'municipality',f.municipality,'address',f.address,'phone',f.phone,'created_at',f.created_at) order by f.created_at desc) from public.health_facilities f where f.status='pending'),'[]'::jsonb),
 'pending_appointments',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'patient_id',a.patient_id,'facility_id',a.facility_id,'professional_id',a.professional_id,'requested_at',a.requested_at,'reason',a.reason,'status',a.status,'created_at',a.created_at) order by a.requested_at asc) from public.appointment_requests a where a.status='pending'),'[]'::jsonb)
 ) into result; return result;
end; $$;
revoke all on function public.medlink_admin_dashboard(uuid) from public,anon,authenticated; grant execute on function public.medlink_admin_dashboard(uuid) to service_role;
create or replace function public.medlink_admin_review_professional(p_professional_id uuid,p_decision text,p_reviewer_id uuid,p_internal_notes text default null)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from private.medlink_admins a where a.user_id=p_reviewer_id and a.is_active) then raise exception 'forbidden'; end if;
 if p_decision not in ('approved','rejected') then raise exception 'invalid decision'; end if;
 update private.health_professional_verification set review_status=p_decision,reviewed_by=p_reviewer_id,reviewed_at=now(),internal_notes=left(p_internal_notes,1000) where professional_id=p_professional_id and review_status='pending';
 if not found then return false; end if;
 update public.health_professionals set status=case when p_decision='approved' then 'active' else 'suspended' end,verified_at=case when p_decision='approved' then now() else null end,updated_at=now() where id=p_professional_id;
 return true;
end; $$;
revoke all on function public.medlink_admin_review_professional(uuid,text,uuid,text) from public,anon,authenticated; grant execute on function public.medlink_admin_review_professional(uuid,text,uuid,text) to service_role;
create or replace function public.medlink_admin_set_facility_status(p_facility_id uuid,p_status text,p_reviewer_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from private.medlink_admins a where a.user_id=p_reviewer_id and a.is_active) then raise exception 'forbidden'; end if;
 if p_status not in ('active','suspended') then raise exception 'invalid status'; end if;
 update public.health_facilities set status=p_status,verified_at=case when p_status='active' then now() else null end,updated_at=now() where id=p_facility_id and status='pending';
 return found;
end; $$;
revoke all on function public.medlink_admin_set_facility_status(uuid,text,uuid) from public,anon,authenticated; grant execute on function public.medlink_admin_set_facility_status(uuid,text,uuid) to service_role;
create or replace function public.medlink_admin_set_appointment_status(p_appointment_id uuid,p_status text,p_reviewer_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare patient uuid;
begin
 if not exists(select 1 from private.medlink_admins a where a.user_id=p_reviewer_id and a.is_active) then raise exception 'forbidden'; end if;
 if p_status not in ('confirmed','rejected') then raise exception 'invalid status'; end if;
 update public.appointment_requests set status=p_status,updated_at=now() where id=p_appointment_id and status='pending' returning patient_id into patient;
 return patient;
end; $$;
revoke all on function public.medlink_admin_set_appointment_status(uuid,text,uuid) from public,anon,authenticated; grant execute on function public.medlink_admin_set_appointment_status(uuid,text,uuid) to service_role;