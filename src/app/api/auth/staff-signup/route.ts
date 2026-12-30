import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { normalizeNigerianPhone } from '@/lib/format';
import { writeAuditLog } from '@/lib/security/audit';
import { enqueueNotification, getSuperAdminAlertEmail } from '@/lib/notifications/outbox';
import { upsertCrmLead } from '@/lib/crm/leads';
import { normalizeIsoDateOrNull } from '@/lib/students/standards';

const staffSignupSchema = z.object({
  school_id: z.string().uuid('Please select a school.'),
  full_name: z.string().trim().min(2, 'Enter your full name.').max(120),
  email: z.string().trim().email('Enter a valid email address.').max(160),
  phone: z.string().trim().max(30).optional().default(''),
  date_of_birth: z.string().trim().max(20).optional().default(''),
  role_title: z.string().trim().min(2, 'Enter your role/position.').max(80),
  requested_role: z.enum(['owner', 'bursar', 'editor']).default('editor'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON request.' } },
      { status: 400 }
    );
  }

  const parsed = staffSignupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'VALIDATION',
          message: parsed.error.issues[0]?.message || 'Please check your registration details.',
        },
      },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const rate = await checkRateLimit({ schoolId: input.school_id, action: 'staff_signup', ip, limit: 6 });
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: 'RATE_LIMITED', message: 'Too many signup attempts. Please wait a minute.' } },
      { status: 429 }
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: school } = await admin
    .from('schools')
    .select('id, name, status')
    .eq('id', input.school_id)
    .in('status', ['active', 'trial'])
    .maybeSingle();

  if (!school) {
    return NextResponse.json(
      { ok: false, error: { code: 'SCHOOL_NOT_FOUND', message: 'Selected school was not found.' } },
      { status: 404 }
    );
  }

  const email = input.email.toLowerCase();
  const fullName = sanitizePlainText(input.full_name, 120);
  const roleTitle = sanitizePlainText(input.role_title, 80);
  const phone = input.phone ? normalizeNigerianPhone(input.phone) : '';
  const dateOfBirth = normalizeIsoDateOrNull(input.date_of_birth);

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password: input.password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      phone,
      role_title: roleTitle,
      requested_school_id: school.id,
      requested_role: input.requested_role,
      approval_status: 'pending',
    },
  });

  if (createErr || !created.user) {
    const isDuplicate = /already|exists|registered/i.test(createErr?.message ?? '');
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: isDuplicate ? 'EMAIL_EXISTS' : 'SIGNUP_FAILED',
          message: isDuplicate
            ? 'An account with this email already exists. Please sign in or use Forgot Password.'
            : createErr?.message || 'Unable to create account.',
        },
      },
      { status: isDuplicate ? 409 : 400 }
    );
  }

  // Insert into staff_profiles with is_active=false; do NOT insert into school_members until Super Admin approves.
  const { error: profileErr } = await admin.from('staff_profiles').insert({
    school_id: school.id,
    user_id: created.user.id,
    full_name: fullName,
    role_title: roleTitle,
    phone,
    date_of_birth: dateOfBirth,
    is_active: false,
    permissions: {
      approval_status: 'pending',
      requested_role: input.requested_role,
      email,
      can_process_results: false,
      can_create_cbt: false,
      can_mark_attendance: false,
      can_post_timeline: false,
    },
  });

  if (profileErr) {
    await admin.auth.admin.deleteUser(created.user.id);
    return NextResponse.json(
      { ok: false, error: { code: 'PROFILE_ERROR', message: 'Could not save staff approval request.' } },
      { status: 500 }
    );
  }

  await enqueueNotification({
    schoolId: school.id,
    channel: 'email',
    recipient: email,
    template: 'staff_signup_received',
    payload: {
      school_name: school.name,
      full_name: fullName,
      role_title: roleTitle,
    },
    idempotencyKey: `staff_signup:${created.user.id}:applicant`,
    sendNow: true,
  });

  await upsertCrmLead({
    schoolId: school.id,
    email,
    fullName,
    phone,
    dateOfBirth,
    segment: 'staff_lead',
    tags: ['staff-signup', input.requested_role],
    stage: 'new',
    source: 'staff_signup',
    metadata: { role_title: roleTitle, requested_role: input.requested_role },
  });

  await enqueueNotification({
    schoolId: school.id,
    channel: 'email',
    recipient: getSuperAdminAlertEmail(),
    template: 'staff_signup_admin_alert',
    payload: {
      school_name: school.name,
      full_name: fullName,
      email,
      role_title: roleTitle,
      requested_role: input.requested_role,
    },
    idempotencyKey: `staff_signup:${created.user.id}:super_admin`,
    sendNow: true,
  });

  await writeAuditLog({
    schoolId: school.id,
    actorUserId: created.user.id,
    action: 'staff.signup_pending',
    targetTable: 'staff_profiles',
    targetId: created.user.id,
    metadata: { requested_role: input.requested_role },
  });

  return NextResponse.json(
    {
      ok: true,
      data: {
        status: 'pending',
        school_name: school.name,
      },
    },
    { status: 201 }
  );
}
