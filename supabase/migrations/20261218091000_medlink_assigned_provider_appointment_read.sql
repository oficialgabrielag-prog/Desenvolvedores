-- Allow authenticated, verified directory owners to view appointment requests assigned to them.
-- Patients retain their existing owner-only policy. Admin access remains Edge-Function-only.
drop policy if exists appointment_requests_assigned_provider_read on public.appointment_requests;
create policy appointment_requests_assigned_provider_read
on public.appointment_requests
for select
to authenticated
using (
  (
    professional_id is not null
    and exists (
      select 1
      from public.health_professionals p
      where p.id = appointment_requests.professional_id
        and p.applicant_user_id = (select auth.uid())
        and p.status = 'active'
        and p.verified_at is not null
    )
  )
  or
  (
    facility_id is not null
    and exists (
      select 1
      from public.health_facilities f
      where f.id = appointment_requests.facility_id
        and f.applicant_user_id = (select auth.uid())
        and f.status = 'active'
        and f.verified_at is not null
    )
  )
);
