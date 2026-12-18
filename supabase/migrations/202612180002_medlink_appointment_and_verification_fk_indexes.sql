create index if not exists appointment_requests_facility_id_idx
  on public.appointment_requests (facility_id)
  where facility_id is not null;

create index if not exists appointment_requests_professional_id_idx
  on public.appointment_requests (professional_id)
  where professional_id is not null;

create index if not exists health_professional_verification_submitted_by_idx
  on private.health_professional_verification (submitted_by)
  where submitted_by is not null;

create index if not exists health_professional_verification_reviewed_by_idx
  on private.health_professional_verification (reviewed_by)
  where reviewed_by is not null;

create index if not exists health_professionals_facility_id_idx
  on public.health_professionals (facility_id)
  where facility_id is not null;