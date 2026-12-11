-- Secure, minimal patient directory for an approved care-team member.
-- Returns only patients who explicitly approved medication visibility.
create or replace function public.list_my_care_patients()
returns table (
  care_link_id uuid,
  patient_id uuid,
  patient_name text,
  requested_role text,
  can_view_medications boolean,
  can_view_dose_history boolean,
  can_record_doses boolean,
  can_manage_medications boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.patient_id, coalesce(p.full_name, 'MemoryMate patient'),
         l.requested_role, l.can_view_medications, l.can_view_dose_history,
         l.can_record_doses, l.can_manage_medications
  from public.care_access_links l
  join public.profiles p on p.id = l.patient_id
  where auth.uid() is not null
    and l.access_user_id = (select auth.uid())
    and l.status = 'active'
    and l.can_view_medications = true
  order by coalesce(p.full_name, 'MemoryMate patient');
$$;

revoke all on function public.list_my_care_patients() from public;
revoke all on function public.list_my_care_patients() from anon;
grant execute on function public.list_my_care_patients() to authenticated;
