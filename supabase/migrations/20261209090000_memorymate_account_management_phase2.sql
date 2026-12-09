-- MemoryMate account management phase 2.
-- Additive only: preserve existing medication rows, ESP32 sync, refill alerts,
-- local notifications, and the patient-owned medication model.

alter table public.care_access_links
  add column if not exists can_manage_medications boolean not null default false;

create table if not exists public.care_invitations (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  invited_role text not null check (invited_role in ('doctor', 'caregiver')),
  code_hash text not null unique,
  expires_at timestamptz not null default (now() + interval '7 days'),
  redeemed_by uuid references auth.users(id) on delete set null,
  redeemed_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint care_invitations_expiry_check check (expires_at > created_at)
);
create index if not exists care_invitations_patient_idx on public.care_invitations(patient_id, created_at desc);
alter table public.care_invitations enable row level security;
revoke all on public.care_invitations from anon, authenticated;

create table if not exists public.medication_change_audit (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  medication_id uuid not null,
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_role text,
  action text not null check (action in ('created', 'updated', 'discontinued', 'deleted')),
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now()
);
create index if not exists medication_change_audit_patient_created_idx on public.medication_change_audit(patient_id, created_at desc);
alter table public.medication_change_audit enable row level security;

create table if not exists public.patient_notifications (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  notification_type text not null,
  title text not null,
  message text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists patient_notifications_patient_created_idx on public.patient_notifications(patient_id, created_at desc);
alter table public.patient_notifications enable row level security;

drop policy if exists "Patients can read their medication audit" on public.medication_change_audit;
create policy "Patients can read their medication audit" on public.medication_change_audit
for select to authenticated using (patient_id = (select auth.uid()));
drop policy if exists "Care team can read permitted medication audit" on public.medication_change_audit;

drop policy if exists "Patients can read their notifications" on public.patient_notifications;
create policy "Patients can read their notifications" on public.patient_notifications
for select to authenticated using (patient_id = (select auth.uid()));
drop policy if exists "Patients can mark their notifications read" on public.patient_notifications;
create policy "Patients can mark their notifications read" on public.patient_notifications
for update to authenticated using (patient_id = (select auth.uid()))
with check (patient_id = (select auth.uid()));
revoke all on public.patient_notifications from anon;
revoke insert, delete on public.patient_notifications from authenticated;
grant select on public.patient_notifications to authenticated;
revoke update on public.patient_notifications from authenticated;
grant update (read_at) on public.patient_notifications to authenticated;
revoke all on public.medication_change_audit from anon;
revoke insert, update, delete on public.medication_change_audit from authenticated;
grant select on public.medication_change_audit to authenticated;

create or replace function public.create_care_invitation(p_invited_role text)
returns text language plpgsql security definer
set search_path = ''
as $$
declare v_code text;
begin
  if auth.uid() is null then raise exception 'Authentication is required'; end if;
  perform public.ensure_my_memorymate_profile();
  if not exists (select 1 from public.profiles where id = auth.uid() and account_role = 'patient') then
    raise exception 'Only patient accounts can create care invitations';
  end if;
  if p_invited_role not in ('doctor', 'caregiver') then raise exception 'Choose a doctor or caregiver invitation'; end if;
  v_code := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.care_invitations(patient_id, invited_role, code_hash)
  values (auth.uid(), p_invited_role, encode(extensions.digest(v_code, 'sha256'), 'hex'));
  return v_code;
end;
$$;

create or replace function public.redeem_care_invitation(p_code text)
returns uuid language plpgsql security definer
set search_path = ''
as $$
declare v_invite public.care_invitations; v_role text; v_name text; v_link_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication is required'; end if;
  if p_code is null or length(trim(p_code)) < 32 or length(trim(p_code)) > 128 then
    raise exception 'Invitation code is invalid or expired';
  end if;
  perform public.ensure_my_memorymate_profile();
  select account_role, coalesce(full_name, '') into v_role, v_name from public.profiles where id = auth.uid();
  select * into v_invite from public.care_invitations
  where code_hash = encode(extensions.digest(trim(p_code), 'sha256'), 'hex')
    and redeemed_at is null and revoked_at is null and expires_at > now()
  for update;
  if not found or v_invite.patient_id = auth.uid() or v_invite.invited_role <> v_role then
    raise exception 'Invitation code is invalid, expired, or intended for a different account type';
  end if;
  insert into public.care_access_links(
    patient_id, access_user_id, requested_role, requester_name, status,
    can_view_medications, can_view_dose_history, can_record_doses, can_manage_medications,
    requested_at, approved_at, revoked_at
  ) values (v_invite.patient_id, auth.uid(), v_role, v_name, 'pending', false, false, false, false, now(), null, null)
  on conflict (patient_id, access_user_id) do update
    set requested_role = excluded.requested_role, requester_name = excluded.requester_name,
        status = 'pending', can_view_medications = false, can_view_dose_history = false,
        can_record_doses = false, can_manage_medications = false,
        requested_at = now(), approved_at = null, revoked_at = null
  returning id into v_link_id;
  update public.care_invitations set redeemed_by = auth.uid(), redeemed_at = now() where id = v_invite.id;
  insert into public.patient_notifications(patient_id, actor_user_id, notification_type, title, message, payload)
  values (v_invite.patient_id, auth.uid(), 'care_access_request', 'New care access request',
    v_name || ' has requested to connect as your ' || v_role || '. Review the request before sharing information.',
    jsonb_build_object('care_link_id', v_link_id, 'role', v_role));
  return v_link_id;
end;
$$;

create or replace function public.respond_to_care_access_request(
  p_link_id uuid, p_approve boolean, p_can_view_medications boolean default true,
  p_can_view_dose_history boolean default true, p_can_record_doses boolean default false,
  p_can_manage_medications boolean default false
)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_role text; v_access_user uuid;
begin
  if auth.uid() is null then raise exception 'Authentication is required'; end if;
  select requested_role, access_user_id into v_role, v_access_user
  from public.care_access_links where id = p_link_id and patient_id = auth.uid() and status = 'pending' for update;
  if not found then raise exception 'Pending care access request not found'; end if;
  update public.care_access_links
  set status = case when p_approve then 'active' else 'revoked' end,
      can_view_medications = p_approve and p_can_view_medications,
      can_view_dose_history = p_approve and p_can_view_dose_history,
      can_record_doses = p_approve and v_role = 'caregiver' and p_can_record_doses,
      can_manage_medications = p_approve and p_can_manage_medications,
      approved_at = case when p_approve then now() else null end,
      revoked_at = case when p_approve then null else now() end, updated_at = now()
  where id = p_link_id and patient_id = auth.uid();
  insert into public.patient_notifications(patient_id, actor_user_id, notification_type, title, message, payload)
  values (v_access_user, auth.uid(), 'care_access_decision',
    case when p_approve then 'Care access approved' else 'Care access declined' end,
    case when p_approve then 'The patient approved your MemoryMate connection.' else 'The patient declined your MemoryMate connection.' end,
    jsonb_build_object('care_link_id', p_link_id, 'approved', p_approve));
end;
$$;

create or replace function public.revoke_patient_care_access(p_link_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_access_user uuid;
begin
  if auth.uid() is null then raise exception 'Authentication is required'; end if;
  update public.care_access_links
  set status = 'revoked', can_view_medications = false, can_view_dose_history = false,
      can_record_doses = false, can_manage_medications = false, revoked_at = now(), updated_at = now()
  where id = p_link_id and patient_id = auth.uid() returning access_user_id into v_access_user;
  if not found then raise exception 'Care access link not found'; end if;
  insert into public.patient_notifications(patient_id, actor_user_id, notification_type, title, message, payload)
  values (v_access_user, auth.uid(), 'care_access_revoked', 'Care access revoked',
    'The patient has revoked your MemoryMate access.', jsonb_build_object('care_link_id', p_link_id));
end;
$$;

create or replace function public.audit_medication_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_patient_id uuid; v_medication_id uuid; v_old jsonb; v_new jsonb;
  v_action text; v_actor_role text; v_medicine_name text;
begin
  if tg_op = 'UPDATE' and old.user_id is distinct from new.user_id then
    raise exception 'Medication ownership cannot be changed';
  end if;
  if tg_op = 'DELETE' then
    v_patient_id := old.user_id; v_medication_id := old.id; v_old := to_jsonb(old);
    v_new := null; v_action := 'deleted'; v_medicine_name := old.medicine_name;
  else
    v_patient_id := new.user_id; v_medication_id := new.id;
    v_old := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
    v_new := to_jsonb(new);
    v_action := case when tg_op = 'INSERT' then 'created'
      when coalesce((to_jsonb(new)->>'active')::boolean, true) = false
       and coalesce((to_jsonb(old)->>'active')::boolean, true) = true then 'discontinued'
      else 'updated' end;
    v_medicine_name := new.medicine_name;
  end if;
  select account_role into v_actor_role from public.profiles where id = auth.uid();
  insert into public.medication_change_audit(patient_id, medication_id, actor_user_id, actor_role, action, old_values, new_values)
  values (v_patient_id, v_medication_id, auth.uid(), v_actor_role, v_action, v_old, v_new);
  if auth.uid() is distinct from v_patient_id then
    insert into public.patient_notifications(patient_id, actor_user_id, notification_type, title, message, payload)
    values (v_patient_id, auth.uid(), 'medication_changed', 'Medication updated',
      coalesce(v_medicine_name, 'A medication') || ' was ' ||
      case v_action when 'created' then 'added' when 'discontinued' then 'discontinued'
        when 'deleted' then 'removed' else 'updated' end || ' by a member of your care team.',
      jsonb_build_object('medication_id', v_medication_id, 'action', v_action));
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists medication_change_audit_trigger on public.medications;
create trigger medication_change_audit_trigger after insert or update or delete
on public.medications for each row execute function public.audit_medication_change();

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.has_active_patient_permission(p_patient_id uuid, p_permission text)
returns boolean language sql stable security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.care_access_links l
    where l.patient_id = p_patient_id and l.access_user_id = (select auth.uid()) and l.status = 'active'
      and case p_permission
        when 'view_medications' then l.can_view_medications
        when 'view_dose_history' then l.can_view_dose_history
        when 'record_doses' then l.can_record_doses
        when 'manage_medications' then l.can_manage_medications
        else false end
  );
$$;
revoke all on function private.has_active_patient_permission(uuid, text) from public, anon;
grant execute on function private.has_active_patient_permission(uuid, text) to authenticated;

drop policy if exists "Care team can read permitted medication audit" on public.medication_change_audit;
create policy "Care team can read permitted medication audit" on public.medication_change_audit
for select to authenticated using (private.has_active_patient_permission(patient_id, 'view_medications'));

drop policy if exists "Care team can view approved medications" on public.medications;
create policy "Care team can view approved medications" on public.medications
for select to authenticated using (private.has_active_patient_permission(user_id, 'view_medications'));
drop policy if exists "Care team can view approved dose logs" on public.medication_dose_logs;
create policy "Care team can view approved dose logs" on public.medication_dose_logs
for select to authenticated using (private.has_active_patient_permission(user_id, 'view_dose_history'));
drop policy if exists "Approved caregivers can record dose logs" on public.medication_dose_logs;
create policy "Approved caregivers can record dose logs" on public.medication_dose_logs
for insert to authenticated with check (
  confirmed_by = (select auth.uid())
  and private.has_active_patient_permission(user_id, 'record_doses')
  and exists (select 1 from public.medications m where m.id = medication_id and m.user_id = medication_dose_logs.user_id)
);

drop policy if exists "Approved care team can insert medications" on public.medications;
create policy "Approved care team can insert medications" on public.medications
for insert to authenticated with check (private.has_active_patient_permission(user_id, 'manage_medications'));
drop policy if exists "Approved care team can update medications" on public.medications;
create policy "Approved care team can update medications" on public.medications
for update to authenticated using (private.has_active_patient_permission(user_id, 'manage_medications'))
with check (private.has_active_patient_permission(user_id, 'manage_medications'));
drop policy if exists "Approved care team can delete medications" on public.medications;
create policy "Approved care team can delete medications" on public.medications
for delete to authenticated using (private.has_active_patient_permission(user_id, 'manage_medications'));

drop function if exists public.has_active_patient_permission(uuid, text);

revoke all on function public.create_care_invitation(text) from public, anon;
revoke all on function public.redeem_care_invitation(text) from public, anon;
revoke all on function public.respond_to_care_access_request(uuid, boolean, boolean, boolean, boolean, boolean) from public, anon;
revoke all on function public.audit_medication_change() from public, anon, authenticated;
grant execute on function public.create_care_invitation(text) to authenticated;
grant execute on function public.redeem_care_invitation(text) to authenticated;
grant execute on function public.respond_to_care_access_request(uuid, boolean, boolean, boolean, boolean, boolean) to authenticated;
revoke insert, update, delete on public.medication_change_audit from anon, authenticated;
revoke insert, delete on public.patient_notifications from anon, authenticated;
