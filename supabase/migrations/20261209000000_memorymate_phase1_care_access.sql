-- MemoryMate Phase 1: patient-controlled doctor and caregiver access.
-- This migration is additive. Existing patient-owned medication, device-sync,
-- notification, and refill-alert data remains owned by its current user.

alter table public.profiles
  add column if not exists account_role text not null default 'patient';

alter table public.profiles
  drop constraint if exists profiles_account_role_check;

alter table public.profiles
  add constraint profiles_account_role_check
  check (account_role in ('patient', 'doctor', 'caregiver'));

create table if not exists public.care_access_links (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  access_user_id uuid not null references auth.users(id) on delete cascade,
  requested_role text not null check (requested_role in ('doctor', 'caregiver')),
  requester_name text not null default '',
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  can_view_medications boolean not null default true,
  can_view_dose_history boolean not null default true,
  can_record_doses boolean not null default false,
  requested_at timestamptz not null default now(),
  approved_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint care_access_links_no_self_link check (patient_id <> access_user_id),
  constraint care_access_links_patient_access_user_unique unique (patient_id, access_user_id)
);

create index if not exists care_access_links_patient_status_idx
  on public.care_access_links(patient_id, status);
create index if not exists care_access_links_access_user_status_idx
  on public.care_access_links(access_user_id, status);

alter table public.care_access_links enable row level security;
grant select on table public.care_access_links to authenticated;

drop policy if exists "Patients can view their care links" on public.care_access_links;
create policy "Patients can view their care links"
  on public.care_access_links for select to authenticated
  using (patient_id = (select auth.uid()));

drop policy if exists "Care team can view their links" on public.care_access_links;
create policy "Care team can view their links"
  on public.care_access_links for select to authenticated
  using (access_user_id = (select auth.uid()));

-- Profiles are initialized once. Account type is intentionally not read from
-- JWTs for authorization; every patient link still requires patient approval.
create or replace function public.ensure_my_memorymate_profile()
returns public.profiles
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_role text;
  v_profile public.profiles;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;

  select case
    when coalesce(raw_user_meta_data ->> 'account_role', 'patient') in ('doctor', 'caregiver')
      then raw_user_meta_data ->> 'account_role'
    else 'patient'
  end
  into v_role
  from auth.users
  where id = auth.uid();

  insert into public.profiles (id, full_name, account_role)
  select id, coalesce(raw_user_meta_data ->> 'full_name', ''), v_role
  from auth.users
  where id = auth.uid()
  on conflict (id) do nothing;

  select * into v_profile from public.profiles where id = auth.uid();
  return v_profile;
end;
$$;

create or replace function public.set_my_memorymate_account_role(p_role text)
returns public.profiles
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_profile public.profiles;
begin
  perform public.ensure_my_memorymate_profile();
  if p_role not in ('patient', 'doctor', 'caregiver') then
    raise exception 'Unsupported account role';
  end if;
  -- A role cannot be switched while access is pending or active, preventing a
  -- link from silently changing meaning after the patient has reviewed it.
  if exists (
    select 1 from public.care_access_links
    where access_user_id = (select auth.uid()) and status in ('pending', 'active')
  ) then
    raise exception 'Revoke or resolve current patient links before changing account role';
  end if;
  update public.profiles
     set account_role = p_role
   where id = (select auth.uid())
   returning * into v_profile;
  return v_profile;
end;
$$;

create or replace function public.request_patient_care_access(p_patient_email text)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_patient_id uuid;
  v_role text;
  v_name text;
begin
  perform public.ensure_my_memorymate_profile();
  select account_role, coalesce(full_name, '') into v_role, v_name
    from public.profiles
   where id = (select auth.uid());

  if v_role not in ('doctor', 'caregiver') then
    raise exception 'Only doctor and caregiver accounts can request patient access';
  end if;

  select id into v_patient_id
    from auth.users
   where lower(email) = lower(trim(p_patient_email))
   limit 1;

  -- Do not reveal whether an email owns a MemoryMate account.
  if v_patient_id is null or v_patient_id = (select auth.uid()) then
    raise exception 'The access request could not be created. Check the patient email.';
  end if;

  insert into public.care_access_links (
    patient_id, access_user_id, requested_role, requester_name, status,
    can_view_medications, can_view_dose_history, can_record_doses,
    requested_at, approved_at, revoked_at
  ) values (
    v_patient_id, (select auth.uid()), v_role, v_name, 'pending',
    true, true, v_role = 'caregiver', now(), null, null
  )
  on conflict (patient_id, access_user_id) do update
    set requested_role = excluded.requested_role,
        requester_name = excluded.requester_name,
        status = case when public.care_access_links.status = 'active' then 'active' else 'pending' end,
        can_view_medications = case when public.care_access_links.status = 'active' then public.care_access_links.can_view_medications else excluded.can_view_medications end,
        can_view_dose_history = case when public.care_access_links.status = 'active' then public.care_access_links.can_view_dose_history else excluded.can_view_dose_history end,
        can_record_doses = case when public.care_access_links.status = 'active' then public.care_access_links.can_record_doses else excluded.can_record_doses end,
        requested_at = case when public.care_access_links.status = 'active' then public.care_access_links.requested_at else now() end,
        approved_at = case when public.care_access_links.status = 'active' then public.care_access_links.approved_at else null end,
        revoked_at = null,
        updated_at = now();
end;
$$;

create or replace function public.respond_to_patient_care_access(
  p_link_id uuid,
  p_approve boolean,
  p_can_view_medications boolean default true,
  p_can_view_dose_history boolean default true,
  p_can_record_doses boolean default false
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_role text;
begin
  select requested_role into v_role
    from public.care_access_links
   where id = p_link_id and patient_id = (select auth.uid())
   for update;

  if v_role is null then
    raise exception 'Care access request not found';
  end if;

  update public.care_access_links
     set status = case when p_approve then 'active' else 'revoked' end,
         can_view_medications = case when p_approve then p_can_view_medications else false end,
         can_view_dose_history = case when p_approve then p_can_view_dose_history else false end,
         -- Doctors are read-only in Phase 1. Caregivers need explicit patient approval.
         can_record_doses = case when p_approve and v_role = 'caregiver' then p_can_record_doses else false end,
         approved_at = case when p_approve then now() else null end,
         revoked_at = case when p_approve then null else now() end,
         updated_at = now()
   where id = p_link_id and patient_id = (select auth.uid());
end;
$$;

create or replace function public.revoke_patient_care_access(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  update public.care_access_links
     set status = 'revoked',
         can_view_medications = false,
         can_view_dose_history = false,
         can_record_doses = false,
         revoked_at = now(),
         updated_at = now()
   where id = p_link_id and patient_id = (select auth.uid());
  if not found then
    raise exception 'Care access link not found';
  end if;
end;
$$;

create or replace function public.has_active_patient_permission(p_patient_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
      from public.care_access_links l
     where l.patient_id = p_patient_id
       and l.access_user_id = (select auth.uid())
       and l.status = 'active'
       and case p_permission
         when 'view_medications' then l.can_view_medications
         when 'view_dose_history' then l.can_view_dose_history
         when 'record_doses' then l.can_record_doses
         else false
       end
  );
$$;

revoke all on function public.ensure_my_memorymate_profile() from public;
revoke all on function public.set_my_memorymate_account_role(text) from public;
revoke all on function public.request_patient_care_access(text) from public;
revoke all on function public.respond_to_patient_care_access(uuid, boolean, boolean, boolean, boolean) from public;
revoke all on function public.revoke_patient_care_access(uuid) from public;
revoke all on function public.has_active_patient_permission(uuid, text) from public;
revoke all on function public.ensure_my_memorymate_profile() from anon;
revoke all on function public.set_my_memorymate_account_role(text) from anon;
revoke all on function public.request_patient_care_access(text) from anon;
revoke all on function public.respond_to_patient_care_access(uuid, boolean, boolean, boolean, boolean) from anon;
revoke all on function public.revoke_patient_care_access(uuid) from anon;
revoke all on function public.has_active_patient_permission(uuid, text) from anon;
grant execute on function public.ensure_my_memorymate_profile() to authenticated;
grant execute on function public.set_my_memorymate_account_role(text) to authenticated;
grant execute on function public.request_patient_care_access(text) to authenticated;
grant execute on function public.respond_to_patient_care_access(uuid, boolean, boolean, boolean, boolean) to authenticated;
grant execute on function public.revoke_patient_care_access(uuid) to authenticated;
grant execute on function public.has_active_patient_permission(uuid, text) to authenticated;

-- Keep patients' existing full control and add only patient-approved read
-- access. ESP32 sync continues to use the patient-owned medication row.
drop policy if exists "Users can view own medications" on public.medications;
create policy "Users can view own medications"
  on public.medications for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Care team can view approved medications" on public.medications;
create policy "Care team can view approved medications"
  on public.medications for select to authenticated
  using (public.has_active_patient_permission(user_id, 'view_medications'));

drop policy if exists "Users can view own dose logs" on public.medication_dose_logs;
create policy "Users can view own dose logs"
  on public.medication_dose_logs for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Care team can view approved dose logs" on public.medication_dose_logs;
create policy "Care team can view approved dose logs"
  on public.medication_dose_logs for select to authenticated
  using (public.has_active_patient_permission(user_id, 'view_dose_history'));
drop policy if exists "Approved caregivers can record dose logs" on public.medication_dose_logs;
create policy "Approved caregivers can record dose logs"
  on public.medication_dose_logs for insert to authenticated
  with check (
    confirmed_by = (select auth.uid())
    and public.has_active_patient_permission(user_id, 'record_doses')
    and exists (
      select 1 from public.medications m
      where m.id = medication_id and m.user_id = medication_dose_logs.user_id
    )
  );
