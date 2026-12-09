# MemoryMate account management — Phase 2

This migration is additive and must be reviewed/tested in a staging Supabase branch before production deployment.

## Included
- Patient-created, single-use, seven-day invitation codes for doctor or caregiver accounts. Only a SHA-256 hash is stored; redemption creates a pending request and does not grant access.
- Patient approval/rejection, revocation, and explicit per-link permissions.
- `can_manage_medications` enforced by RLS for doctor or caregiver medication writes.
- Append-only medication change audit records with actor ID/role, timestamp, action, and before/after snapshots.
- Patient inbox notifications whenever a linked care-team member adds, edits, discontinues, or deletes a medication.
- Patient notifications when a care request is submitted, approved, declined, or revoked.

## Preserved
- Existing medication IDs and patient ownership (`medications.user_id`).
- Existing ESP32-S3/C3 firmware, API, drawer assignment, schedule sync, and calibration logic.
- Existing dose logs, stock notifications, refill alerts, voice-alert infrastructure, and auth setup.
- Existing website and its shared Supabase project are not modified by this repository migration.

## Important rollout notes
- Do not apply this migration directly to production until it passes staging tests for patient, doctor, caregiver, unapproved, revoked, and unrelated accounts.
- The patient must explicitly enable `can_manage_medications`; caregiver dose recording remains a separate permission.
- `medication_change_audit` has no client insert/update/delete privileges. Its trigger writes audit records.
- Notifications are durable in-app inbox entries. They do not claim to be remote push notifications.
- The current phase uses role-bound invitation codes; it does not verify a doctor's professional registration. Add a verified-provider workflow before presenting accounts as clinically credentialed.
