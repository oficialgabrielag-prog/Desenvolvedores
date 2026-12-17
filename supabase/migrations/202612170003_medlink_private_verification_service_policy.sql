drop policy if exists health_professional_verification_service_access on private.health_professional_verification;
create policy health_professional_verification_service_access
  on private.health_professional_verification
  for all
  to service_role
  using (true)
  with check (true);
