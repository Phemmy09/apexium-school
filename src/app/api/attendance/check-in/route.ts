import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getStaffContext } from '@/lib/auth/session';
import { getDbForSchool } from '@/lib/tenant/db';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import {
  extractAttendanceConfig,
  getLagosDateAndStatus,
  haversineMeters,
  verifyRotatingQrToken,
} from '@/lib/attendance/security';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { writeAuditLog } from '@/lib/security/audit';

const DEVICE_COOKIE = 'apexium_device_id';

const checkInSchema = z.object({
  school_slug: z.string().trim().min(2).max(80),
  mode: z.enum(['gate', 'room']).default('gate'),
  rotating_token: z.string().max(120).optional().default(''),
  room_id: z.string().uuid().optional(),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
  accuracy: z.number().finite().min(0).optional(),
  device_label: z.string().max(120).optional().default('Browser Device'),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON request.' } },
      { status: 400 }
    );
  }

  const parsed = checkInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: 'VALIDATION', message: 'Invalid check-in payload.' } },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const staff = await getStaffContext(input.school_slug);
  if (!staff) {
    return NextResponse.json(
      { ok: false, error: { code: 'AUTH_REQUIRED', message: 'Please sign in to mark attendance.' } },
      { status: 401 }
    );
  }

  const ctx = await getCurrentSchool(input.school_slug);
  if (!ctx || ctx.school.id !== staff.schoolId) {
    return NextResponse.json(
      { ok: false, error: { code: 'SCHOOL_NOT_FOUND', message: 'School mismatch or not found.' } },
      { status: 404 }
    );
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);

  const { data: settingsRow } = await client
    .from('school_settings')
    .select('portal_toggles')
    .eq('school_id', schoolId)
    .maybeSingle();

  const config = extractAttendanceConfig(settingsRow?.portal_toggles);

  // Security Check 1: Rotating QR verification (blocks WhatsApp screenshot sharing)
  if (input.rotating_token) {
    if (!verifyRotatingQrToken(schoolId, input.rotating_token, 45)) {
      await writeAuditLog({
        schoolId,
        actorUserId: staff.userId,
        action: 'attendance.expired_qr_blocked',
        targetTable: 'attendance_logs',
        targetId: staff.userId,
      });
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'EXPIRED_QR',
            message:
              'This QR code has expired. Please scan the live rotating screen directly at the school gate.',
          },
        },
        { status: 400 }
      );
    }
  } else if (config.require_rotating_qr) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'ROTATING_QR_REQUIRED',
          message:
            'Static posters are disabled for this school. Please scan the live Gate Kiosk screen.',
        },
      },
      { status: 400 }
    );
  }

  // Security Check 2: GPS Campus Geofencing (blocks scanning from home)
  let distanceMeters: number | null = null;
  if (config.enforce_geofence && config.campus_lat !== null && config.campus_lng !== null) {
    if (typeof input.lat !== 'number' || typeof input.lng !== 'number') {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'GPS_REQUIRED',
            message:
              'Location verification is required to mark attendance. Please allow GPS access on your phone and retry.',
          },
        },
        { status: 400 }
      );
    }

    distanceMeters = haversineMeters(config.campus_lat, config.campus_lng, input.lat, input.lng);
    if (distanceMeters > config.geofence_radius_m) {
      await writeAuditLog({
        schoolId,
        actorUserId: staff.userId,
        action: 'attendance.geofence_rejected',
        targetTable: 'attendance_logs',
        targetId: staff.userId,
        metadata: { distanceMeters, allowedRadius: config.geofence_radius_m },
      });
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'OUTSIDE_CAMPUS',
            message: `You are approximately ${distanceMeters}m away from campus (allowed radius: ${config.geofence_radius_m}m). Attendance can only be marked inside the school.`,
          },
        },
        { status: 403 }
      );
    }
  }

  // Lookup or auto-bind staff profile row for this signed-in user
  let { data: profile } = await client
    .from('staff_profiles')
    .select('id, full_name, role_title, permissions')
    .eq('school_id', schoolId)
    .eq('user_id', staff.userId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!profile) {
    const fallbackName = staff.role === 'owner' ? 'School Owner' : 'Staff Member';
    const { data: created } = await client
      .from('staff_profiles')
      .insert({
        school_id: schoolId,
        user_id: staff.userId,
        full_name: fallbackName,
        role_title: staff.role === 'owner' ? 'School Owner' : 'Staff',
        is_active: true,
        permissions: { approval_status: 'approved' },
      })
      .select('id, full_name, role_title, permissions')
      .single();
    profile = created ?? null;
  }

  if (!profile) {
    return NextResponse.json(
      { ok: false, error: { code: 'PROFILE_NOT_FOUND', message: 'Staff profile could not be loaded.' } },
      { status: 500 }
    );
  }

  // Security Check 3: Strict 1-Phone Device Lock (prevents second phone & buddy-punching)
  const existingCookie = req.cookies.get(DEVICE_COOKIE)?.value?.trim() || '';
  const deviceId = existingCookie || crypto.randomUUID();
  const shouldSetCookie = !existingCookie;
  const perms = (profile.permissions ?? {}) as Record<string, unknown>;
  const boundDeviceId = typeof perms.bound_device_id === 'string' ? perms.bound_device_id : '';
  const deviceLabel = sanitizePlainText(input.device_label || 'Registered Phone', 80);

  if (config.enforce_device_lock) {
    if (boundDeviceId && boundDeviceId !== deviceId) {
      await writeAuditLog({
        schoolId,
        actorUserId: staff.userId,
        action: 'attendance.second_device_blocked',
        targetTable: 'staff_profiles',
        targetId: String(profile.id),
      });
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'DEVICE_MISMATCH',
            message:
              'This account is locked to another registered phone. Ask your School Admin to click "Reset Device" in Attendance Security if you changed phones.',
          },
        },
        { status: 403 }
      );
    }

    // Check if this phone is already bound to a different staff member in the same school
    const { data: otherProfiles } = await client
      .from('staff_profiles')
      .select('id, full_name, permissions')
      .eq('school_id', schoolId)
      .neq('id', profile.id)
      .is('deleted_at', null);

    const sharedWith = (otherProfiles ?? []).find((row) => {
      const rp = (row.permissions ?? {}) as Record<string, unknown>;
      return typeof rp.bound_device_id === 'string' && rp.bound_device_id === deviceId;
    });

    if (sharedWith) {
      await writeAuditLog({
        schoolId,
        actorUserId: staff.userId,
        action: 'attendance.buddy_scan_blocked',
        targetTable: 'staff_profiles',
        targetId: String(profile.id),
        metadata: { conflictProfileId: String(sharedWith.id) },
      });
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'DEVICE_ALREADY_BOUND',
            message:
              'This phone is already registered to another staff member. Buddy clock-in on a shared phone is blocked.',
          },
        },
        { status: 403 }
      );
    }

    if (!boundDeviceId) {
      await client
        .from('staff_profiles')
        .update({
          permissions: {
            ...perms,
            bound_device_id: deviceId,
            bound_device_label: deviceLabel,
            bound_at: new Date().toISOString(),
          },
        })
        .eq('id', profile.id)
        .eq('school_id', schoolId);
    }
  }

  // Security Check 4: Authoritative Africa/Lagos Server Clock
  const { dateIso, timeLabel, status } = getLagosDateAndStatus(config.cutoff_time_lagos);
  const nowIso = new Date().toISOString();

  const { data: existingLog } = await client
    .from('attendance_logs')
    .select('id, time_in, time_out, status')
    .eq('school_id', schoolId)
    .eq('person_type', 'staff')
    .eq('person_id', profile.id)
    .eq('attendance_date', dateIso)
    .maybeSingle();

  let action: 'clock_in' | 'clock_out' | 'already_checked_in' = 'clock_in';
  let finalStatus: 'on_time' | 'late' = status;

  if (!existingLog) {
    await client.from('attendance_logs').insert({
      school_id: schoolId,
      person_type: 'staff',
      person_id: profile.id,
      person_name: String(profile.full_name),
      class_name: String(profile.role_title || 'Staff'),
      attendance_date: dateIso,
      time_in: nowIso,
      status,
      method: 'qr',
      sync_status: 'synced',
    });
    action = 'clock_in';
  } else {
    finalStatus = existingLog.status === 'late' ? 'late' : 'on_time';
    const timeInMs = existingLog.time_in ? Date.parse(String(existingLog.time_in)) : Date.now();
    const elapsedMinutes = (Date.now() - timeInMs) / 60_000;

    if (!existingLog.time_out && elapsedMinutes >= 5) {
      await client
        .from('attendance_logs')
        .update({ time_out: nowIso })
        .eq('id', existingLog.id)
        .eq('school_id', schoolId);
      action = 'clock_out';
    } else {
      action = 'already_checked_in';
    }
  }

  // Update classroom live status if this was a classroom QR scan
  let roomName = '';
  if (input.mode === 'room' && input.room_id) {
    const { data: room } = await client
      .from('classrooms')
      .update({
        active_teacher_name: String(profile.full_name),
        last_scan_at: nowIso,
      })
      .eq('id', input.room_id)
      .eq('school_id', schoolId)
      .select('name')
      .maybeSingle();
    roomName = String(room?.name ?? '');
  }

  const res = NextResponse.json({
    ok: true,
    data: {
      action,
      person_name: String(profile.full_name),
      role_title: String(profile.role_title || 'Staff'),
      status: finalStatus,
      time_label: timeLabel,
      date_iso: dateIso,
      room_name: roomName,
      distance_meters: distanceMeters,
      device_newly_bound: config.enforce_device_lock && !boundDeviceId,
    },
  });

  if (shouldSetCookie) {
    res.cookies.set(DEVICE_COOKIE, deviceId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  return res;
}
