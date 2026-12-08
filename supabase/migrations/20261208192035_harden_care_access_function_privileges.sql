-- Supabase projects can grant EXECUTE directly to anon through default ACLs.
-- These patient-access functions require an authenticated session.
revoke all on function public.ensure_my_memorymate_profile() from anon;
revoke all on function public.set_my_memorymate_account_role(text) from anon;
revoke all on function public.request_patient_care_access(text) from anon;
revoke all on function public.respond_to_patient_care_access(uuid, boolean, boolean, boolean, boolean) from anon;
revoke all on function public.revoke_patient_care_access(uuid) from anon;
revoke all on function public.has_active_patient_permission(uuid, text) from anon;
