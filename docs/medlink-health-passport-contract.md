# MEDLINK health passport data contract

The health passport stores personal records entered by the patient. Supported categories are consultation, exam, vaccination, medication, allergy, condition and other.

## Privacy
- Row Level Security is enabled.
- Authenticated patients can select only rows whose patient_id equals auth.uid().
- Anonymous users have no table privileges.
- Patients can insert, edit and delete only their own self-reported records.
- The mobile client cannot mark a record as verified or set verified_at.
- A record is shown as verified only when a trusted backend workflow explicitly changes its verification fields.

## Scope and limitations
- This phase stores text metadata only; it does not upload medical files or images.
- Patient-entered records are labelled self-reported and are not clinical evidence.
- The passaporte is an organiser, not a diagnostic tool or replacement for medical advice.
