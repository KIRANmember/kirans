import { supabase } from './supabase';

export type CareRole = 'patient' | 'doctor' | 'caregiver';
export type CareLink = {
  id: string; patient_id: string; access_user_id: string;
  requested_role: 'doctor' | 'caregiver'; requester_name: string;
  status: 'pending' | 'active' | 'revoked';
  can_view_medications: boolean; can_view_dose_history: boolean;
  can_record_doses: boolean; can_manage_medications: boolean;
  requested_at: string; approved_at: string | null; revoked_at: string | null;
};
export type PatientNotification = {
  id: string; notification_type: string; title: string; message: string;
  payload: Record<string, unknown>; created_at: string; read_at: string | null;
};

export async function ensureCareProfile() {
  const { data, error } = await supabase.rpc('ensure_my_memorymate_profile');
  if (error) throw error;
  return data as { id: string; full_name: string; account_role: CareRole };
}
export async function setCareRole(role: CareRole) {
  const { data, error } = await supabase.rpc('set_my_memorymate_account_role', { p_role: role });
  if (error) throw error;
  return data as { id: string; full_name: string; account_role: CareRole };
}
export async function createCareInvitation(role: 'doctor' | 'caregiver') {
  const { data, error } = await supabase.rpc('create_care_invitation', { p_invited_role: role });
  if (error) throw error;
  return String(data);
}
export async function redeemCareInvitation(code: string) {
  const { data, error } = await supabase.rpc('redeem_care_invitation', { p_code: code.trim() });
  if (error) throw error;
  return String(data);
}
export async function listMyCareLinks(userId: string) {
  const { data, error } = await supabase.from('care_access_links').select('*')
    .or('patient_id.eq.' + userId + ',access_user_id.eq.' + userId)
    .order('requested_at', { ascending: false });
  if (error) throw error;
  return (data || []) as CareLink[];
}
export async function respondToCareRequest(input: {
  linkId: string; approve: boolean; canViewMedications: boolean;
  canViewDoseHistory: boolean; canRecordDoses: boolean; canManageMedications: boolean;
}) {
  const { error } = await supabase.rpc('respond_to_care_access_request', {
    p_link_id: input.linkId, p_approve: input.approve,
    p_can_view_medications: input.canViewMedications,
    p_can_view_dose_history: input.canViewDoseHistory,
    p_can_record_doses: input.canRecordDoses,
    p_can_manage_medications: input.canManageMedications,
  });
  if (error) throw error;
}
export async function revokeCareAccess(linkId: string) {
  const { error } = await supabase.rpc('revoke_patient_care_access', { p_link_id: linkId });
  if (error) throw error;
}
export async function getPatientNotifications(patientId: string) {
  const { data, error } = await supabase.from('patient_notifications').select('*')
    .eq('patient_id', patientId).order('created_at', { ascending: false }).limit(50);
  if (error) throw error;
  return (data || []) as PatientNotification[];
}
export async function markNotificationRead(notificationId: string) {
  const { error } = await supabase.from('patient_notifications')
    .update({ read_at: new Date().toISOString() }).eq('id', notificationId);
  if (error) throw error;
}
