import crypto from 'node:crypto';
import { getServerEnv } from '@/lib/env';

export interface AttendanceSecurityConfig {
  campus_lat: number | null;
  campus_lng: number | null;
  geofence_radius_m: number;
  cutoff_time_lagos: string; // HH:MM (24-hour, Africa/Lagos)
  enforce_geofence: boolean;
  enforce_device_lock: boolean;
  require_rotating_qr: boolean;
  notify_parents_on_arrival: boolean;
}

export const DEFAULT_ATTENDANCE_CONFIG: AttendanceSecurityConfig = {
  campus_lat: null,
  campus_lng: null,
  geofence_radius_m: 150,
  cutoff_time_lagos: '08:00',
  enforce_geofence: false,
  enforce_device_lock: true,
  require_rotating_qr: false,
  notify_parents_on_arrival: true,
};

export function extractAttendanceConfig(portalToggles: unknown): AttendanceSecurityConfig {
  if (!portalToggles || typeof portalToggles !== 'object') {
    return { ...DEFAULT_ATTENDANCE_CONFIG };
  }
  const raw = (portalToggles as Record<string, unknown>).attendance_config;
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ATTENDANCE_CONFIG };
  }
  const c = raw as Record<string, unknown>;
  const lat = typeof c.campus_lat === 'number' && Number.isFinite(c.campus_lat) ? c.campus_lat : null;
  const lng = typeof c.campus_lng === 'number' && Number.isFinite(c.campus_lng) ? c.campus_lng : null;
  const radiusRaw = Number(c.geofence_radius_m);
  const geofence_radius_m =
    Number.isFinite(radiusRaw) && radiusRaw >= 30 && radiusRaw <= 2000
      ? Math.round(radiusRaw)
      : 150;
  const cutoffRaw = typeof c.cutoff_time_lagos === 'string' ? c.cutoff_time_lagos.trim() : '08:00';
  const cutoff_time_lagos = /^\d{2}:\d{2}$/.test(cutoffRaw) ? cutoffRaw : '08:00';

  return {
    campus_lat: lat,
    campus_lng: lng,
    geofence_radius_m,
    cutoff_time_lagos,
    enforce_geofence: Boolean(c.enforce_geofence) && lat !== null && lng !== null,
    enforce_device_lock:
      typeof c.enforce_device_lock === 'boolean' ? c.enforce_device_lock : true,
    require_rotating_qr: Boolean(c.require_rotating_qr),
    notify_parents_on_arrival:
      typeof c.notify_parents_on_arrival === 'boolean' ? c.notify_parents_on_arrival : true,
  };
}

function getAttendanceSigningSecret(): string {
  const env = getServerEnv();
  return env.CRON_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || 'apexium-attendance-hmac-fallback';
}

function signWindow(schoolId: string, windowIndex: number): string {
  const secret = getAttendanceSigningSecret();
  return crypto
    .createHmac('sha256', secret)
    .update(`qr:${schoolId}:${windowIndex}`)
    .digest('hex')
    .slice(0, 20);
}

/**
 * Generates an HMAC-signed rotating token valid for the current and immediately following window
 * so screenshots shared over WhatsApp expire in ~45–90 seconds.
 */
export function generateRotatingQrToken(
  schoolId: string,
  windowSeconds = 45
): { token: string; expiresAtIso: string; secondsLeft: number } {
  const nowSec = Math.floor(Date.now() / 1000);
  const windowIndex = Math.floor(nowSec / windowSeconds);
  const nextBoundary = (windowIndex + 1) * windowSeconds;
  const secondsLeft = Math.max(1, nextBoundary - nowSec);
  const sig = signWindow(schoolId, windowIndex);
  return {
    token: `v1.${windowIndex}.${sig}`,
    expiresAtIso: new Date(nextBoundary * 1000).toISOString(),
    secondsLeft,
  };
}

export function verifyRotatingQrToken(
  schoolId: string,
  token: string,
  windowSeconds = 45
): boolean {
  const parts = String(token || '').trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;

  const tokenWindow = Number.parseInt(parts[1] ?? '', 10);
  const providedSig = parts[2] ?? '';
  if (!Number.isFinite(tokenWindow) || !/^[0-9a-f]{20}$/.test(providedSig)) {
    return false;
  }

  const currentWindow = Math.floor(Date.now() / 1000 / windowSeconds);
  // Accept current window and immediately preceding window (tolerance for camera scan latency)
  if (tokenWindow !== currentWindow && tokenWindow !== currentWindow - 1) {
    return false;
  }

  const expectedSig = signWindow(schoolId, tokenWindow);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Computes great-circle distance in meters between two WGS84 coordinates.
 */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const a = s1 * s1 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * s2 * s2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return Math.round(R * c);
}

/**
 * Always computes attendance date and on-time/late status using authoritative Africa/Lagos server time
 * so users cannot cheat by changing their phone's local clock.
 */
export function getLagosDateAndStatus(cutoffHHMM = '08:00'): {
  dateIso: string;
  timeLabel: string;
  status: 'on_time' | 'late';
} {
  const now = new Date();
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const y = dateParts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = dateParts.find((p) => p.type === 'month')?.value ?? '01';
  const d = dateParts.find((p) => p.type === 'day')?.value ?? '01';
  const dateIso = `${y}-${m}-${d}`;

  const timeParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const hh = Number(timeParts.find((p) => p.type === 'hour')?.value ?? '0');
  const mm = Number(timeParts.find((p) => p.type === 'minute')?.value ?? '0');
  const currentMinutes = hh * 60 + mm;

  const [cutH = 8, cutM = 0] = cutoffHHMM.split(':').map((n) => Number.parseInt(n, 10));
  const cutoffMinutes =
    (Number.isFinite(cutH) ? cutH : 8) * 60 + (Number.isFinite(cutM) ? cutM : 0);

  const timeLabel = new Intl.DateTimeFormat('en-NG', {
    timeZone: 'Africa/Lagos',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(now);

  return {
    dateIso,
    timeLabel,
    status: currentMinutes <= cutoffMinutes ? 'on_time' : 'late',
  };
}
