# MemoryMate Phase 1 — care access

Apply `migrations/20261209000000_memorymate_phase1_care_access.sql` only after the existing PillMate schema and weekly medication review SQL are already present in the target Supabase project.

## What it adds

- `patient`, `doctor`, and `caregiver` account roles.
- Patient-owned care-access requests. A doctor or caregiver submits the patient's account email; the patient must approve before any health data is readable.
- Per-link permissions for medication viewing, dose-history viewing, and caregiver dose confirmation.
- Patient revocation, which removes permissions immediately.

## Safety properties

- A role is not authorization. Every cross-account read is enforced by Supabase RLS through an active, patient-approved link.
- Doctors remain read-only in this phase. Caregivers can record a dose only when the patient explicitly enables it.
- Patient medication ownership is unchanged, so ESP32 drawer sync, refill alerts, voice alerts, and existing dashboard flows continue to use the same patient-owned records.
- The access-request RPC does not disclose whether an email has a MemoryMate account.

## Before release

1. Apply the migration in a staging project and test as a patient, caregiver, and doctor.
2. Use Supabase's RLS policy tester to verify that unapproved and revoked users cannot select medications or dose logs.
3. Apply the migration to production during a planned deployment window. No production data migration is required.
