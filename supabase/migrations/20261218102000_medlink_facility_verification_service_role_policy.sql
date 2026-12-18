drop policy if exists medlink_service_role_facility_verification on private.health_facility_verification;
create policy medlink_service_role_facility_verification
on private.health_facility_verification
for all to service_role
using (true)
with check (true);
