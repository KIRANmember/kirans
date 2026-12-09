import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import {
  CareLink, CareRole, PatientNotification, ensureCareProfile, setCareRole,
  createCareInvitation, redeemCareInvitation, listMyCareLinks, respondToCareRequest,
  revokeCareAccess, getPatientNotifications, markNotificationRead,
} from './lib/careAccess';
import { supabase } from './lib/supabase';

const palette = { blue: '#1676B8', navy: '#173B59', muted: '#718496', line: '#E4EBF1', white: '#FFFFFF', soft: '#E8F3FA', green: '#16845E', red: '#C94A4A' };
type DoseLog = { id: string; user_id: string; medication_id: string; scheduled_at: string; status: 'taken' | 'missed' | 'skipped'; confirmed_by: string | null };
type AuditRow = { id: string; patient_id: string; medication_id: string; actor_user_id: string | null; actor_role: string | null; action: string; old_values: Record<string, unknown> | null; new_values: Record<string, unknown> | null; created_at: string };
type Medication = { id: string; user_id: string; medicine_name: string; total_pills: number; pills_remaining: number; daily_dose: number; reminder_times: string[] | null; active: boolean; drawer_number: number | null };
type Props = { session: Session; onBack: () => void };
function Card({ children }: { children: React.ReactNode }) { return <View style={{ backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, borderRadius: 14, padding: 14, marginTop: 10 }}>{children}</View>; }
function Action({ label, onPress, secondary = false }: { label: string; onPress: () => void; secondary?: boolean }) { return <Pressable onPress={onPress} style={{ backgroundColor: secondary ? palette.soft : palette.blue, borderRadius: 10, padding: 12, alignItems: 'center', marginTop: 9 }}><Text style={{ color: secondary ? palette.blue : '#fff', fontWeight: '800' }}>{label}</Text></Pressable>; }
function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder: string }) { return <View style={{ marginTop: 9 }}><Text style={{ color: palette.navy, fontWeight: '700', fontSize: 12, marginBottom: 5 }}>{label}</Text><TextInput value={value} onChangeText={onChange} placeholder={placeholder} autoCapitalize="none" style={{ borderWidth: 1, borderColor: palette.line, borderRadius: 9, padding: 10, color: palette.navy }}/></View>; }

export default function CareAccessScreen({ session, onBack }: Props) {
  const userId = session.user.id;
  const [role, setRole] = useState<CareRole>('patient');
  const [links, setLinks] = useState<CareLink[]>([]);
  const [notifications, setNotifications] = useState<PatientNotification[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [auditRows, setAuditRows] = useState<AuditRow[]>([]);
  const [doseLogs, setDoseLogs] = useState<DoseLog[]>([]);
  const [busy, setBusy] = useState(true);
  const [working, setWorking] = useState(false);
  const [inviteRole, setInviteRole] = useState<'doctor' | 'caregiver'>('doctor');
  const [inviteCode, setInviteCode] = useState('');
  const [redeemCode, setRedeemCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newStock, setNewStock] = useState('30');
  const [newDose, setNewDose] = useState('1');
  const [newTimes, setNewTimes] = useState('09:00');
  const [editValues, setEditValues] = useState<Record<string, { name: string; times: string }>>({});

  async function load() {
    setBusy(true);
    try {
      const profile = await ensureCareProfile();
      setRole(profile.account_role);
      const [careLinks, inbox] = await Promise.all([listMyCareLinks(userId), getPatientNotifications(userId)]);
      setLinks(careLinks);
      setNotifications(inbox);
      const medicationPatientIds = careLinks.filter(x => x.access_user_id === userId && x.status === 'active' && x.can_view_medications).map(x => x.patient_id);
      const historyPatientIds = careLinks.filter(x => x.access_user_id === userId && x.status === 'active' && x.can_view_dose_history).map(x => x.patient_id);
      const auditPatientIds = profile.account_role === 'patient' ? [userId] : medicationPatientIds;
      if (auditPatientIds.length) {
        const { data: audit, error: auditError } = await supabase.from('medication_change_audit')
          .select('id,patient_id,medication_id,actor_user_id,actor_role,action,old_values,new_values,created_at')
          .in('patient_id', auditPatientIds).order('created_at', { ascending: false }).limit(50);
        if (auditError) throw auditError;
        setAuditRows((audit || []) as AuditRow[]);
      } else setAuditRows([]);
      if (medicationPatientIds.length) {
        const { data, error } = await supabase.from('medications')
          .select('id,user_id,medicine_name,total_pills,pills_remaining,daily_dose,reminder_times,active,drawer_number')
          .in('user_id', medicationPatientIds).eq('active', true).order('medicine_name');
        if (error) throw error;
        const rows = (data || []) as Medication[];
        setMedications(rows);
        setEditValues(Object.fromEntries(rows.map(m => [m.id, { name: m.medicine_name, times: (m.reminder_times || []).join(', ') }])));
        const { data: logs, error: logError } = await supabase.from('medication_dose_logs')
          .select('id,user_id,medication_id,scheduled_at,status,confirmed_by')
          .in('user_id', patientIds).order('scheduled_at', { ascending: false }).limit(50);
        if (logError) throw logError;
        setDoseLogs((logs || []) as DoseLog[]);
      } else {
        setMedications([]);
        setEditValues({});
      }
      if (historyPatientIds.length) {
        const { data: logs, error: logError } = await supabase.from('medication_dose_logs')
          .select('id,user_id,medication_id,scheduled_at,status,confirmed_by')
          .in('user_id', historyPatientIds).order('scheduled_at', { ascending: false }).limit(50);
        if (logError) throw logError;
        setDoseLogs((logs || []) as DoseLog[]);
      } else setDoseLogs([]);
    } catch (e) {
      Alert.alert('Care access', e instanceof Error ? e.message : 'Could not load care access.');
    } finally { setBusy(false); }
  }
  useEffect(() => { load(); }, []);

  async function changeRole(next: CareRole) {
    if (next === role) return;
    setWorking(true);
    try { const profile = await setCareRole(next); setRole(profile.account_role); await load(); }
    catch (e) { Alert.alert('Account type not changed', e instanceof Error ? e.message : 'Resolve pending or active links first.'); }
    finally { setWorking(false); }
  }
  async function generateInvite() {
    setWorking(true);
    try { const code = await createCareInvitation(inviteRole); setInviteCode(code); }
    catch (e) { Alert.alert('Invitation not created', e instanceof Error ? e.message : 'Try again.'); }
    finally { setWorking(false); }
  }
  async function redeem() {
    if (!redeemCode.trim()) return;
    setWorking(true);
    try { await redeemCareInvitation(redeemCode); setRedeemCode(''); Alert.alert('Request sent', 'The patient must approve the request before you can view any information.'); await load(); }
    catch (e) { Alert.alert('Could not redeem code', e instanceof Error ? e.message : 'Check the code and account type.'); }
    finally { setWorking(false); }
  }
  async function decide(link: CareLink, approve: boolean, viewMedications: boolean, viewHistory: boolean, manage: boolean, recordDoses = false) {
    setWorking(true);
    try {
      await respondToCareRequest({ linkId: link.id, approve, canViewMedications: approve && viewMedications, canViewDoseHistory: approve && viewHistory, canRecordDoses: approve && recordDoses, canManageMedications: approve && manage });
      await load();
    } catch (e) { Alert.alert('Could not update request', e instanceof Error ? e.message : 'Try again.'); }
    finally { setWorking(false); }
  }
  async function revoke(link: CareLink) {
    Alert.alert('Revoke care access?', 'This immediately removes this account’s access to your MemoryMate information.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Revoke', style: 'destructive', onPress: async () => { setWorking(true); try { await revokeCareAccess(link.id); await load(); } catch (e) { Alert.alert('Could not revoke', e instanceof Error ? e.message : 'Try again.'); } finally { setWorking(false); } } },
    ]);
  }
  async function saveMedication(med: Medication) {
    const value = editValues[med.id];
    const times = value.times.split(',').map(t => t.trim()).filter(Boolean);
    if (!value.name.trim() || times.some(t => !/^([01]\\d|2[0-3]):[0-5]\\d$/.test(t))) {
      Alert.alert('Check medication details', 'Enter a medicine name and valid 24-hour times such as 09:00, 21:00.');
      return;
    }
    setWorking(true);
    try {
      const { error } = await supabase.from('medications').update({ medicine_name: value.name.trim(), reminder_times: times }).eq('id', med.id).eq('user_id', med.user_id);
      if (error) throw error;
      Alert.alert('Medication updated', 'The patient will see an in-app notification and an audit entry.');
      await load();
    } catch (e) { Alert.alert('Update failed', e instanceof Error ? e.message : 'Check the patient’s permissions.'); }
    finally { setWorking(false); }
  }
  async function discontinue(med: Medication) {
    Alert.alert('Discontinue medication?', 'This will mark the medicine inactive in the patient’s medication list.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Discontinue', style: 'destructive', onPress: async () => {
        setWorking(true);
        try { const { error } = await supabase.from('medications').update({ active: false }).eq('id', med.id).eq('user_id', med.user_id); if (error) throw error; await load(); }
        catch (e) { Alert.alert('Could not discontinue', e instanceof Error ? e.message : 'Try again.'); }
        finally { setWorking(false); }
      } },
    ]);
  }
  async function addMedication(patientId: string) {
    const stock = Number(newStock), dose = Number(newDose);
    const times = newTimes.split(',').map(t => t.trim()).filter(Boolean);
    if (!newName.trim() || !Number.isInteger(stock) || stock < 1 || !Number.isFinite(dose) || dose <= 0 || !times.length || times.some(t => !/^([01]\\d|2[0-3]):[0-5]\\d$/.test(t))) {
      Alert.alert('Check medication details', 'Enter a name, positive pack quantity and daily dose, and valid 24-hour reminder times.');
      return;
    }
    setWorking(true);
    try {
      const { error } = await supabase.from('medications').insert({
        user_id: patientId, medicine_name: newName.trim(), total_pills: stock, pills_remaining: stock,
        daily_dose: dose, reminder_times: times, active: true, schedule_mode: 'fixed_times',
        day_pattern: 'daily', doses_per_day: times.length, pills_per_dose: 1,
      });
      if (error) throw error;
      setNewName(''); setNewStock('30'); setNewDose('1'); setNewTimes('09:00');
      Alert.alert('Medication added', 'The patient will see an in-app notification and an audit entry.');
      await load();
    } catch (e) { Alert.alert('Could not add medication', e instanceof Error ? e.message : 'Check the patient’s permissions.'); }
    finally { setWorking(false); }
  }
  async function readNotification(item: PatientNotification) {
    try { await markNotificationRead(item.id); await load(); }
    catch (e) { Alert.alert('Could not update notification', e instanceof Error ? e.message : 'Try again.'); }
  }

  const incoming = links.filter(x => x.patient_id === userId && x.status === 'pending');
  const outgoing = links.filter(x => x.access_user_id === userId);
  const activePatients = outgoing.filter(x => x.status === 'active' && x.can_view_medications);
  const activeTeam = links.filter(x => x.patient_id === userId && x.status === 'active');

  return <View>
    <Action label="← Back to dashboard" secondary onPress={onBack}/>
    <Text style={{ fontSize: 20, fontWeight: '900', color: palette.navy, marginTop: 14 }}>Care team & account access</Text>
    <Text style={{ color: palette.muted, marginTop: 4 }}>Patients stay in control. A connection never shares information until the patient approves it.</Text>
    {busy ? <ActivityIndicator color={palette.blue} style={{ marginTop: 30 }}/> : <>
      <Card>
        <Text style={{ color: palette.navy, fontWeight: '800' }}>Account type</Text>
        <Text style={{ color: palette.muted, marginTop: 4 }}>Choose the role for this MemoryMate account. A role does not itself grant access.</Text>
        {(['patient','doctor','caregiver'] as CareRole[]).map(r =>
          <Pressable key={r} onPress={() => changeRole(r)} style={{ padding: 10, borderRadius: 9, marginTop: 7, backgroundColor: role === r ? palette.soft : '#F8FAFC' }}>
            <Text style={{ color: role === r ? palette.blue : palette.navy, fontWeight: '800' }}>{role === r ? '✓ ' : ''}{r[0].toUpperCase()+r.slice(1)}</Text>
          </Pressable>
        )}
      </Card>
      {role === 'patient' ? <>
        <Card>
          <Text style={{ color: palette.navy, fontWeight: '800' }}>Invite a doctor or caregiver</Text>
          <Text style={{ color: palette.muted, marginTop: 4 }}>Generate a one-time code and share it privately. It expires after seven days.</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            {(['doctor','caregiver'] as const).map(r => <Pressable key={r} onPress={() => setInviteRole(r)} style={{ flex: 1, padding: 10, borderRadius: 9, backgroundColor: inviteRole === r ? palette.soft : '#F8FAFC' }}><Text style={{ textAlign: 'center', color: palette.navy, fontWeight: '800' }}>{r}</Text></Pressable>)}
          </View>
          <Action label={working ? 'Please wait…' : 'Generate invitation code'} onPress={generateInvite}/>
          {inviteCode ? <View style={{ backgroundColor: '#F3F7FA', padding: 12, borderRadius: 9, marginTop: 10 }}><Text selectable style={{ color: palette.navy, fontWeight: '900', letterSpacing: 1 }}>{inviteCode}</Text><Text style={{ color: palette.muted, fontSize: 11, marginTop: 4 }}>This code is shown only once. Share it only with the intended person.</Text></View> : null}
        </Card>
        {incoming.map(link => <Card key={link.id}>
          <Text style={{ color: palette.navy, fontWeight: '800' }}>Pending {link.requested_role} request</Text>
          <Text style={{ color: palette.muted, marginTop: 4 }}>{link.requester_name || 'Care team member'} · {new Date(link.requested_at).toLocaleString()}</Text>
          <Action label="Approve medication view only" onPress={() => decide(link, true, true, false, false)}/>
          <Action label="Approve dose history view only" secondary onPress={() => decide(link, true, false, true, false)}/>
          <Action label="Approve medication and history view" secondary onPress={() => decide(link, true, true, true, false)}/>
          <Action label="Approve and allow medication management" secondary onPress={() => decide(link, true, true, true, true)}/>
          {link.requested_role === 'caregiver' ? <Action label="Approve caregiver dose recording" secondary onPress={() => decide(link, true, true, true, false, true)}/> : null}
          <Action label="Decline request" secondary onPress={() => decide(link, false, false, false, false)}/>
        </Card>)}
        {activeTeam.map(link => <Card key={link.id}>
          <Text style={{ color: palette.navy, fontWeight: '800' }}>{link.requester_name || link.requested_role} · {link.requested_role}</Text>
          <Text style={{ color: palette.muted, marginTop: 4 }}>Medication viewing: {link.can_view_medications ? 'On' : 'Off'} · History: {link.can_view_dose_history ? 'On' : 'Off'} · Medication management: {link.can_manage_medications ? 'On' : 'Off'}</Text>
          <Action label="Revoke access" secondary onPress={() => revoke(link)}/>
        </Card>)}
      </> : <>
        <Card>
          <Text style={{ color: palette.navy, fontWeight: '800' }}>Connect to a patient</Text>
          <Text style={{ color: palette.muted, marginTop: 4 }}>Enter the one-time invitation code shared by the patient. The patient must approve the request.</Text>
          <Field label="Invitation code" value={redeemCode} onChange={setRedeemCode} placeholder="Paste invitation code"/>
          <Action label={working ? 'Please wait…' : 'Send access request'} onPress={redeem}/>
        </Card>
        {outgoing.map(link => <Card key={link.id}>
          <Text style={{ color: palette.navy, fontWeight: '800' }}>Patient connection · {link.status}</Text>
          <Text style={{ color: palette.muted, marginTop: 4 }}>Patient reference: {link.patient_id.slice(0,8)}… · Medication access: {link.can_view_medications ? 'On' : 'Off'} · Management: {link.can_manage_medications ? 'On' : 'Off'}</Text>
        </Card>)}
        {activePatients.filter(x => x.can_manage_medications).map(link => <Card key={'add-'+link.id}>
          <Text style={{ color: palette.navy, fontWeight: '800' }}>Add medication for patient {link.patient_id.slice(0,8)}…</Text>
          <Field label="Medicine name" value={newName} onChange={setNewName} placeholder="Medicine name"/>
          <Field label="Pack quantity" value={newStock} onChange={setNewStock} placeholder="30"/>
          <Field label="Daily dose" value={newDose} onChange={setNewDose} placeholder="1"/>
          <Field label="Reminder times (24-hour, comma separated)" value={newTimes} onChange={setNewTimes} placeholder="09:00, 21:00"/>
          <Action label="Add medication" onPress={() => addMedication(link.patient_id)}/>
        </Card>)}
        {medications.map(med => <Card key={med.id}>
          <Text style={{ color: palette.navy, fontWeight: '800' }}>{med.medicine_name} · Patient {med.user_id.slice(0,8)}…</Text>
          <Text style={{ color: palette.muted, marginTop: 3 }}>{med.pills_remaining}/{med.total_pills} tablets · {med.daily_dose} per day · Drawer {med.drawer_number || 'not assigned'}</Text>
          {activePatients.some(x => x.patient_id === med.user_id && x.can_manage_medications) ? <>
            <Field label="Medicine name" value={editValues[med.id]?.name || ''} onChange={v => setEditValues(old => ({ ...old, [med.id]: { ...old[med.id], name: v } }))} placeholder="Medicine name"/>
            <Field label="Reminder times" value={editValues[med.id]?.times || ''} onChange={v => setEditValues(old => ({ ...old, [med.id]: { ...old[med.id], times: v } }))} placeholder="09:00, 21:00"/>
            <Action label="Save medication changes" onPress={() => saveMedication(med)}/>
            <Action label="Discontinue medication" secondary onPress={() => discontinue(med)}/>
          </> : null}
        </Card>)}
      </>}
      {doseLogs.length ? <><Text style={{ color: palette.navy, fontWeight: '900', fontSize: 17, marginTop: 18 }}>Patient dose history</Text>{doseLogs.map(item => <Card key={item.id}>
        <Text style={{ color: palette.navy, fontWeight: '800' }}>{medications.find(m => m.id === item.medication_id)?.medicine_name || 'Medication'} · {item.status.toUpperCase()}</Text>
        <Text style={{ color: palette.muted, marginTop: 4 }}>Patient {item.user_id.slice(0,8)}… · {new Date(item.scheduled_at).toLocaleString()}</Text>
      </Card>)}</> : null}
      {auditRows.length ? <><Text style={{ color: palette.navy, fontWeight: '900', fontSize: 17, marginTop: 18 }}>Medication change history</Text>{auditRows.map(item => <Card key={item.id}>
        <Text style={{ color: palette.navy, fontWeight: '800' }}>{item.action[0].toUpperCase()+item.action.slice(1)} · {item.actor_role || 'account'}</Text>
        <Text style={{ color: palette.muted, marginTop: 4 }}>Patient {item.patient_id.slice(0,8)}… · Actor {item.actor_user_id ? item.actor_user_id.slice(0,8)+'…' : 'system'} · {new Date(item.created_at).toLocaleString()}</Text>
        <Text style={{ color: palette.muted, fontSize: 11, marginTop: 4 }}>Previous: {item.old_values ? String(item.old_values.medicine_name || '—') + ' · reminders ' + JSON.stringify(item.old_values.reminder_times || []) : '—'}</Text>
        <Text style={{ color: palette.muted, fontSize: 11 }}>Current: {item.new_values ? String(item.new_values.medicine_name || '—') + ' · reminders ' + JSON.stringify(item.new_values.reminder_times || []) : '—'}</Text>
      </Card>)}</> : null}
      {notifications.length ? <><Text style={{ color: palette.navy, fontWeight: '900', fontSize: 17, marginTop: 18 }}>Notifications</Text>{notifications.map(item => <Card key={item.id}>
        <Text style={{ color: palette.navy, fontWeight: '800' }}>{item.title}</Text>
        <Text style={{ color: palette.muted, marginTop: 4 }}>{item.message}</Text>
        <Text style={{ color: palette.muted, fontSize: 10, marginTop: 5 }}>{new Date(item.created_at).toLocaleString()} · {item.read_at ? 'Read' : 'Unread'}</Text>
        {!item.read_at ? <Action label="Mark as read" secondary onPress={() => readNotification(item)}/> : null}
      </Card>)}</> : null}
      <Action label="Refresh care access" secondary onPress={load}/>
      <Text style={{ color: palette.muted, fontSize: 11, marginTop: 12 }}>Role labels are self-selected and are not professional credential verification. Share invitation codes only with the intended recipient.</Text>
    </>}
  </View>;
}
