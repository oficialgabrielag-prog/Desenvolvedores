alter table public.health_professionals add column if not exists applicant_user_id uuid references auth.users(id) on delete set null;
alter table public.health_facilities add column if not exists applicant_user_id uuid references auth.users(id) on delete set null;
create index if not exists health_professionals_applicant_user_idx on public.health_professionals(applicant_user_id) where applicant_user_id is not null;
create index if not exists health_facilities_applicant_user_idx on public.health_facilities(applicant_user_id) where applicant_user_id is not null;
drop policy if exists health_professionals_applicant_read on public.health_professionals;
create policy health_professionals_applicant_read on public.health_professionals for select to authenticated using (applicant_user_id = (select auth.uid()));
drop policy if exists health_facilities_applicant_read on public.health_facilities;
create policy health_facilities_applicant_read on public.health_facilities for select to authenticated using (applicant_user_id = (select auth.uid()));

create or replace function public.medlink_submit_professional_application(p_applicant_id uuid,p_full_name text,p_professional_type text,p_specialty text,p_province text,p_municipality text,p_credential_type text,p_registration_number text,p_phone text,p_whatsapp text,p_consultation_mode text,p_about text) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_id uuid;
begin
 if p_applicant_id is null then raise exception 'applicant_required'; end if;
 insert into public.health_professionals(applicant_user_id,full_name,professional_type,specialty,province,municipality,public_phone,public_whatsapp,consultation_mode,about,status,verified_at)
 values(p_applicant_id,btrim(p_full_name),p_professional_type,btrim(p_specialty),btrim(p_province),btrim(p_municipality),nullif(btrim(p_phone),''),nullif(btrim(p_whatsapp),''),p_consultation_mode,nullif(btrim(p_about),''),'pending',null) returning id into v_id;
 insert into private.health_professional_verification(professional_id,submitted_by,credential_type,professional_registration_number,document_storage_path,review_status)
 values(v_id,p_applicant_id,btrim(p_credential_type),nullif(btrim(p_registration_number),''),null,'pending');
 return v_id;
end; $$;

create or replace function public.medlink_submit_facility_application(p_applicant_id uuid,p_name text,p_facility_type text,p_province text,p_municipality text,p_address text,p_phone text,p_whatsapp text,p_opening_hours text,p_description text,p_credential_type text,p_registration_number text) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_id uuid;
begin
 if p_applicant_id is null then raise exception 'applicant_required'; end if;
 insert into public.health_facilities(applicant_user_id,name,facility_type,province,municipality,address,phone,whatsapp,opening_hours,description,status,verified_at)
 values(p_applicant_id,btrim(p_name),p_facility_type,btrim(p_province),btrim(p_municipality),nullif(btrim(p_address),''),nullif(btrim(p_phone),''),nullif(btrim(p_whatsapp),''),nullif(btrim(p_opening_hours),''),nullif(btrim(p_description),''),'pending',null) returning id into v_id;
 insert into private.health_facility_verification(facility_id,submitted_by,credential_type,registration_number,document_storage_path,review_status)
 values(v_id,p_applicant_id,btrim(p_credential_type),nullif(btrim(p_registration_number),''),null,'pending');
 return v_id;
end; $$;

create or replace function public.medlink_attach_verification_document(p_document_kind text,p_document_id uuid,p_applicant_id uuid,p_storage_path text) returns boolean
language plpgsql security definer set search_path = public, private, storage as $$
declare v_bucket text := 'medlink-verification-documents';
begin
 if p_document_kind not in ('professional','facility') or p_document_id is null or p_applicant_id is null or p_storage_path is null
 or split_part(p_storage_path,'/',1) <> p_applicant_id::text or split_part(p_storage_path,'/',2) <> p_document_kind
 or split_part(p_storage_path,'/',3) <> p_document_id::text or array_length(string_to_array(p_storage_path,'/'),1) <> 4 then raise exception 'invalid_document_path'; end if;
 if not exists(select 1 from storage.objects where bucket_id=v_bucket and name=p_storage_path) then raise exception 'document_not_found'; end if;
 if p_document_kind='professional' then
  update private.health_professional_verification set document_storage_path=p_storage_path where professional_id=p_document_id and submitted_by=p_applicant_id and review_status='pending';
 else
  update private.health_facility_verification set document_storage_path=p_storage_path where facility_id=p_document_id and submitted_by=p_applicant_id and review_status='pending';
 end if;
 return found;
end; $$;

revoke all on function public.medlink_submit_professional_application(uuid,text,text,text,text,text,text,text,text,text,text,text) from public,anon,authenticated;
revoke all on function public.medlink_submit_facility_application(uuid,text,text,text,text,text,text,text,text,text,text,text) from public,anon,authenticated;
revoke all on function public.medlink_attach_verification_document(text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.medlink_submit_professional_application(uuid,text,text,text,text,text,text,text,text,text,text,text) to service_role;
grant execute on function public.medlink_submit_facility_application(uuid,text,text,text,text,text,text,text,text,text,text,text) to service_role;
grant execute on function public.medlink_attach_verification_document(text,uuid,uuid,text) to service_role;