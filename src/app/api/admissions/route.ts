import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { admissionSubmitSchema } from '@/lib/validation/schemas';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createLocalPreviewClient, isLocalPreviewMode } from '@/lib/tenant/local-preview';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { verifyTurnstileToken } from '@/lib/security/turnstile';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { enqueueNotification } from '@/lib/notifications/outbox';
import { upsertCrmLead } from '@/lib/crm/leads';
import { writeAuditLog } from '@/lib/security/audit';
import { logEvent } from '@/lib/security/logger';
import { normalizeIsoDateOrNull } from '@/lib/students/standards';

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  let rawJson: unknown;
  try {
    rawJson = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON request body.' } },
      { status: 400 }
    );
  }

  const parsed = admissionSubmitSchema.safeParse(rawJson);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Please check all required fields.',
        },
      },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const ctx = await getCurrentSchool(input.school_slug);
  if (!ctx || (ctx.school.status !== 'active' && ctx.school.status !== 'trial')) {
    return NextResponse.json(
      { ok: false, error: { code: 'SCHOOL_NOT_FOUND', message: 'School is not accepting submissions.' } },
      { status: 404 }
    );
  }

  const schoolId = ctx.school.id;
  const rate = await checkRateLimit({ schoolId, action: 'admissions_submit', ip, limit: 10 });
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait a minute.' } },
      { status: 429 }
    );
  }

  const turnstileOk = await verifyTurnstileToken(input.turnstile_token, ip);
  if (!turnstileOk) {
    return NextResponse.json(
      { ok: false, error: { code: 'BOT_CHECK_FAILED', message: 'Verification failed. Please try again.' } },
      { status: 400 }
    );
  }

  const admin = isLocalPreviewMode()
    ? createLocalPreviewClient(schoolId)
    : createSupabaseAdminClient();

  // Verify session belongs to this school and is open
  const { data: sessionRow } = await admin
    .from('admission_sessions')
    .select('id, name, is_open')
    .eq('id', input.session_id)
    .eq('school_id', schoolId)
    .eq('is_open', true)
    .is('deleted_at', null)
    .maybeSingle();

  if (!sessionRow) {
    return NextResponse.json(
      { ok: false, error: { code: 'SESSION_CLOSED', message: 'Selected admission session is closed.' } },
      { status: 400 }
    );
  }

  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const applicationNumber = `APP-${year}-${suffix}`;

  const { data: inserted, error } = await admin
    .from('admission_applications')
    .insert({
      school_id: schoolId,
      session_id: sessionRow.id,
      application_number: applicationNumber,
      student_first_name: sanitizePlainText(input.student_first_name, 100),
      student_last_name: sanitizePlainText(input.student_last_name, 100),
      student_other_name: sanitizePlainText(input.student_other_name, 100),
      date_of_birth: input.date_of_birth,
      gender: input.gender,
      section: sanitizePlainText(input.section, 100),
      class_applying: sanitizePlainText(input.class_applying, 80),
      previous_school: sanitizePlainText(input.previous_school, 150),
      parent_name: sanitizePlainText(input.parent_name, 120),
      parent_relationship: sanitizePlainText(input.parent_relationship, 60),
      parent_phone: input.parent_phone,
      parent_email: input.parent_email.toLowerCase(),
      parent_date_of_birth: normalizeIsoDateOrNull(input.parent_date_of_birth),
      home_address: sanitizePlainText(input.home_address, 300),
      medical_notes: sanitizePlainText(input.medical_notes, 600),
      consent_accepted: true,
      consent_at: new Date().toISOString(),
      status: 'pending',
    })
    .select('id, application_number, section, class_applying')
    .single();

  if (error || !inserted) {
    logEvent('error', 'admission_insert_failed', {
      schoolId,
      route: '/api/admissions',
      code: error?.code,
    });
    return NextResponse.json(
      { ok: false, error: { code: 'DB_ERROR', message: 'Could not save application. Please retry.' } },
      { status: 500 }
    );
  }

  const studentFullName = `${sanitizePlainText(input.student_first_name, 100)} ${sanitizePlainText(input.student_last_name, 100)}`.trim();

  await upsertCrmLead({
    schoolId,
    email: input.parent_email.toLowerCase(),
    fullName: sanitizePlainText(input.parent_name, 120),
    phone: input.parent_phone,
    dateOfBirth: normalizeIsoDateOrNull(input.parent_date_of_birth),
    segment: 'prospective_parent_admission',
    tags: [inserted.section, inserted.class_applying, 'admission-pending'],
    stage: 'new',
    source: 'admission_form',
    metadata: {
      application_number: inserted.application_number,
      student_name: studentFullName,
      section: inserted.section,
      class_applying: inserted.class_applying,
    },
  });

  await enqueueNotification({
    schoolId,
    channel: 'email',
    recipient: input.parent_email.toLowerCase(),
    template: 'admission_received',
    payload: {
      school_name: ctx.school.name,
      school_slug: ctx.school.slug,
      application_number: inserted.application_number,
      student_name: studentFullName,
      section: inserted.section,
      class_applying: inserted.class_applying,
      parent_name: sanitizePlainText(input.parent_name, 120),
      parent_email: input.parent_email.toLowerCase(),
    },
    idempotencyKey: `admission:${inserted.id}:email`,
    sendNow: true,
  });

  if (ctx.settings.contact_email) {
    await enqueueNotification({
      schoolId,
      channel: 'email',
      recipient: ctx.settings.contact_email.toLowerCase(),
      template: 'admission_school_alert',
      payload: {
        school_name: ctx.school.name,
        school_slug: ctx.school.slug,
        application_number: inserted.application_number,
        student_name: studentFullName,
        section: inserted.section,
        class_applying: inserted.class_applying,
        parent_name: sanitizePlainText(input.parent_name, 120),
        parent_email: input.parent_email.toLowerCase(),
        parent_phone: input.parent_phone,
      },
      idempotencyKey: `admission:${inserted.id}:school_alert`,
      sendNow: true,
    });
  }

  await writeAuditLog({
    schoolId,
    action: 'admission.submitted',
    targetTable: 'admission_applications',
    targetId: inserted.id,
    ipAddress: ip,
  });

  logEvent('info', 'admission_submitted', {
    schoolId,
    route: '/api/admissions',
    targetId: inserted.id,
    durationMs: Date.now() - startedAt,
  });

  return NextResponse.json(
    {
      ok: true,
      data: {
        application_number: inserted.application_number,
        student_name: `${input.student_first_name} ${input.student_last_name}`,
        section: inserted.section,
        class_applying: inserted.class_applying,
      },
    },
    { status: 201 }
  );
}
