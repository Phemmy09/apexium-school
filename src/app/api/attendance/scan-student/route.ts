import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getStaffContext } from '@/lib/auth/session';
import { getDbForSchool } from '@/lib/tenant/db';
import { extractAttendanceConfig, getLagosDateAndStatus } from '@/lib/attendance/security';
import { enqueueNotification } from '@/lib/notifications/outbox';
import { getPublicAssetUrl } from '@/lib/tenant/resolve';

const scanStudentSchema = z.object({
  qr_token_or_adm: z.string().trim().min(2).max(120),
  status_override: z.enum(['on_time', 'late']).optional(),
});

export async function POST(req: NextRequest) {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'editor'].includes(staff.role)) {
    return NextResponse.json(
      { ok: false, error: { code: 'FORBIDDEN', message: 'Staff sign-in required for Gate Scanner.' } },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON.' } },
      { status: 400 }
    );
  }

  const parsed = scanStudentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: 'VALIDATION', message: 'Enter or scan a valid Student ID / QR code.' } },
      { status: 400 }
    );
  }

  const code = parsed.data.qr_token_or_adm.trim();
  const { client, schoolId } = await getDbForSchool(staff.schoolId);

  // Match either students.qr_token or students.admission_number (case-insensitive)
  let { data: student } = await client
    .from('students')
    .select('id, first_name, last_name, admission_number, class_name, guardian_email, qr_token, photo_path, blood_group')
    .eq('school_id', schoolId)
    .ilike('qr_token', code)
    .is('deleted_at', null)
    .maybeSingle();

  if (!student) {
    const byAdm = await client
      .from('students')
      .select('id, first_name, last_name, admission_number, class_name, guardian_email, qr_token, photo_path, blood_group')
      .eq('school_id', schoolId)
      .ilike('admission_number', code)
      .is('deleted_at', null)
      .maybeSingle();
    student = byAdm.data ?? null;
  }

  if (!student) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'STUDENT_NOT_FOUND',
          message: `No active student matched "${code}".`,
        },
      },
      { status: 404 }
    );
  }

  const { data: settingsRow } = await client
    .from('school_settings')
    .select('portal_toggles')
    .eq('school_id', schoolId)
    .maybeSingle();

  const config = extractAttendanceConfig(settingsRow?.portal_toggles);
  const { dateIso, timeLabel, status: serverStatus } = getLagosDateAndStatus(config.cutoff_time_lagos);
  const finalStatus = parsed.data.status_override ?? serverStatus;
  const studentName = `${String(student.first_name)} ${String(student.last_name)}`.trim();

  const { data: existing } = await client
    .from('attendance_logs')
    .select('id, status')
    .eq('school_id', schoolId)
    .eq('person_type', 'student')
    .eq('person_id', student.id)
    .eq('attendance_date', dateIso)
    .maybeSingle();

  let alreadyMarked = false;
  let parentNotified = false;

  if (existing && existing.status !== 'absent') {
    alreadyMarked = true;
  } else {
    await client.from('attendance_logs').upsert(
      {
        school_id: schoolId,
        person_type: 'student',
        person_id: student.id,
        person_name: studentName,
        class_name: String(student.class_name),
        attendance_date: dateIso,
        time_in: new Date().toISOString(),
        status: finalStatus,
        method: 'qr',
        sync_status: 'synced',
      },
      { onConflict: 'school_id,person_type,person_id,attendance_date' }
    );

    const guardianEmail = String(student.guardian_email ?? '').trim().toLowerCase();
    if (config.notify_parents_on_arrival && guardianEmail) {
      const { data: schRow } = await client
        .from('schools')
        .select('name')
        .eq('id', schoolId)
        .maybeSingle();

      await enqueueNotification({
        schoolId,
        channel: 'email',
        recipient: guardianEmail,
        template: 'student_arrival_alert',
        payload: {
          school_name: String(schRow?.name ?? staff.schoolSlug),
          school_slug: staff.schoolSlug,
          student_name: studentName,
          class_name: String(student.class_name),
          arrival_time: timeLabel,
          status_label: finalStatus === 'on_time' ? 'On Time' : 'Late Arrival',
        },
        idempotencyKey: `arrival:${student.id}:${dateIso}`,
        sendNow: true,
      });
      parentNotified = true;
    }
  }

  return NextResponse.json({
    ok: true,
    data: {
      student_name: studentName,
      admission_number: String(student.admission_number),
      class_name: String(student.class_name),
      photo_url: getPublicAssetUrl((student.photo_path as string | null) ?? null),
      blood_group: String(student.blood_group ?? ''),
      status: existing?.status && alreadyMarked ? existing.status : finalStatus,
      time_label: timeLabel,
      already_marked: alreadyMarked,
      parent_notified: parentNotified,
    },
  });
}
