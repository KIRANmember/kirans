export type DeviceStatus = {
  device?: string;
  wifiConnected?: boolean;
  ip?: string;
  timeSynced?: boolean;
  localTime?: string;
  scheduleCount?: number;
  reminderActive?: boolean;
  activeDrawer?: number | null;
  calibratedDrawers?: number[];
};

export type DeviceMedication = {
  id: string;
  medicine_name: string;
  reminder_times: string[] | null;
  drawer_number: number | null;
};

export function normaliseDeviceUrl(value: string) {
  const trimmed = value.trim().replace(/\/$/, '');
  if (!trimmed) throw new Error('Enter the ESP32-S3 IP address or hostname.');
  return /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
}

async function request<T>(baseUrl: string, path: string, method = 'GET', body?: unknown): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await response.text();
    let data: any = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text }; }
    if (!response.ok) throw new Error(data.error || data.message || `ESP32 returned HTTP ${response.status}`);
    return data as T;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('No response from the ESP32-S3. Check that your phone hotspot is on and the S3 is connected to it.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function getDeviceStatus(baseUrl: string) {
  return request<DeviceStatus>(baseUrl, '/api/status');
}

export async function syncDeviceSchedules(baseUrl: string, medications: DeviceMedication[]) {
  const eligible = medications
    .filter((med) => med.drawer_number !== null && med.drawer_number >= 1 && med.drawer_number <= 4)
    .map((med) => ({
      medicationId: med.id,
      medicineName: med.medicine_name,
      drawer: med.drawer_number,
      times: (med.reminder_times || []).filter((time) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time)),
      enabled: true,
    }))
    .filter((med) => med.times.length > 0);

  const timeResult = await request<{ ok: boolean }>(baseUrl, '/api/time', 'POST', { epochMs: Date.now() });
  if (!timeResult.ok) throw new Error('The ESP32 did not accept the phone time.');
  const scheduleResult = await request<{ ok: boolean; scheduleCount: number }>(
    baseUrl, '/api/schedules', 'POST', { schedules: eligible },
  );
  return { ...scheduleResult, skipped: medications.length - eligible.length };
}

export function moveServo(baseUrl: string, drawer: number, angle: number) {
  if (!Number.isInteger(drawer) || drawer < 1 || drawer > 4) {
    throw new Error('Drawer number must be between 1 and 4.');
  }
  if (!Number.isInteger(angle) || angle < 0 || angle > 180) {
    throw new Error('Servo angle must be between 0 and 180.');
  }
  return request<{ ok: boolean }>(
    baseUrl,
    `/api/servo?index=${drawer - 1}&angle=${angle}`,
    'POST',
  );
}

export function saveDrawerCalibration(
  baseUrl: string,
  drawer: number,
  openAngle: number,
  closedAngle: number,
) {
  return request<{ ok: boolean }>(baseUrl, '/api/calibration', 'POST', {
    drawer, openAngle, closedAngle,
  });
}
