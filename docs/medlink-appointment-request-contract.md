# MEDLINK appointment request contract

The mobile app creates consultation requests; it does not confirm appointments.

## Data ownership
- Each row belongs to exactly one authenticated patient.
- Patients can read only their own requests.
- Patients can insert requests only for their own auth user ID, with initial status `pending`.
- Patients can only change the status of their own pending request to `cancelled`.
- The mobile client cannot set a request to `confirmed` or `rejected`.

## Provider eligibility
A database trigger rejects requests unless the selected facility or professional is active and has a non-null verification timestamp. Exactly one target (facility or professional) is required.

## Time validation
Requested date/time must be at least 15 minutes in the future. The app submits ISO timestamps; the UI asks for Angola local time.

## Operational limitation
There is currently no provider/staff account mapping or provider-side scheduling console. Requests remain pending until an authorised server-side workflow or staff console is implemented. No slot is reserved and no appointment is confirmed by this feature.

## Sensitive information
The optional note is private to the patient. The UI advises against entering sensitive clinical details. Medical records are not stored in this table.
