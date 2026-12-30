import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentSchool, getPublicAssetUrl } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { normalizeNigerianPhone } from '@/lib/format';
import { writeAuditLog } from '@/lib/security/audit';
import { sanitizeStudentRowForClient } from '@/lib/students/standards';
import {
  attachStudentSessionCookie,
  clearStudentSessionCookie,
  createStudentSessionToken,
  hashStudentPortalPassword,
  verifyStudentPortalPassword,
} from '@/lib/students/session';

const authSchema = z.object({
  action: z.enum(['activate', 'login', 'reset_password']),
  school_slug: z.string().trim().min(2).max(63),
  admission_number: z.string().trim().min(3).max(60),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(72),
  verification_contact: z.string().trim().max(160).optional().default(''),
  verification_email: z.string().trim().max(160).optional().default(''),
});

function phonesMatch(stored: string, provided: string): boolean {
  const sDigits = normalizeNigerianPhone(stored).replace(/\D/g, '');
  const pDigits = normalizeNigerianPhone(provided).replace(/\D/g, '');
  if (!sDigits || !pDigits) return false;
  if (sDigits === pDigits) return true;
  if (sDigits.length >= 7 && pDigits.length >= 7) {
    return sDigits.slice(-7) === pDigits.slice(-7);
  }
  return false;
}

function emailsMatch(stored: string, provided: string): boolean {
  const s = stored.trim().toLowerCase();
  const p = provided.trim().toLowerCase();
  return Boolean(s && p && s === p);
}

function nameMatchesFallback(
  firstName: string,
  lastName: string,
  provided: string
): boolean {
  const target = `${firstName} ${lastName}`.trim().toLowerCase().replace(/\s+/g, ' ');
  const reverse = `${lastName} ${firstName}`.trim().toLowerCase().replace(/\s+/g, ' ');
  const candidate = provided.trim().toLowerCase().replace(/\s+/g, ' ');
  return Boolean(candidate && (candidate === target || candidate === reverse));
}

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

  const parsed = authSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'VALIDATION',
          message: parsed.error.issues[0]?.message || 'Please check your login details.',
        },
      },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const ctx = await getCurrentSchool(input.school_slug);
  if (!ctx) {
    return NextResponse.json(
      { ok: false, error: { code: 'SCHOOL_NOT_FOUND', message: 'School not found.' } },
      { status: 404 }
    );
  }

  const rate = await checkRateLimit({
    schoolId: ctx.school.id,
    action: 'student_portal_auth',
    ip,
    limit: 12,
    windowMs: 5 * 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many attempts. Please wait a few minutes and try again.',
        },
      },
      { status: 429 }
    );
  }

  const { client, schoolId } = await getDbForSchool(ctx.school.id);
  const admNo = input.admission_number.trim().toUpperCase();

  const { data: student } = await client
    .from('students')
    .select('*')
    .eq('school_id', schoolId)
    .ilike('admission_number', admNo)
    .is('deleted_at', null)
    .maybeSingle();

  if (!student) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'STUDENT_NOT_FOUND',
          message: 'No active student record matched that Admission Number at this school.',
        },
      },
      { status: 404 }
    );
  }

  const row = student as Record<string, unknown>;
  const existingHash =
    typeof row.portal_password_hash === 'string' && row.portal_password_hash.trim()
      ? row.portal_password_hash
      : null;
  const storedPhone = String(row.guardian_phone ?? '');
  const storedEmail = String(row.guardian_email ?? '');
  const firstName = String(row.first_name ?? '');
  const lastName = String(row.last_name ?? '');

  if (input.action === 'activate') {
    if (existingHash) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'ALREADY_ACTIVATED',
            message:
              'This student portal account is already active. Please use Sign In (or Reset Password if forgotten).',
          },
        },
        { status: 409 }
      );
    }

    const contact = input.verification_contact.trim();
    const hasGuardianContact = Boolean(storedPhone.trim() || storedEmail.trim());
    const verified = hasGuardianContact
      ? phonesMatch(storedPhone, contact) || emailsMatch(storedEmail, contact)
      : nameMatchesFallback(firstName, lastName, contact);

    if (!verified) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VERIFICATION_FAILED',
            message: hasGuardianContact
              ? 'Enter the registered Parent/Guardian phone number or email on file for this Admission Number.'
              : 'Enter the student full name on file to verify activation.',
          },
        },
        { status: 403 }
      );
    }

    const passwordHash = hashStudentPortalPassword(input.password);
    const { data: updated, error } = await client
      .from('students')
      .update({
        portal_password_hash: passwordHash,
        updated_at: new Date().toISOString(),
      })
      .eq('id', String(row.id))
      .eq('school_id', schoolId)
      .select('*')
      .single();

    if (error || !updated) {
      return NextResponse.json(
        { ok: false, error: { code: 'DB_ERROR', message: 'Could not activate student portal.' } },
        { status: 500 }
      );
    }

    await writeAuditLog({
      schoolId,
      actorUserId: null,
      action: 'student.portal_activated',
      targetTable: 'students',
      targetId: String(row.id),
    });

    const sanitized = sanitizeStudentRowForClient(
      updated as Record<string, unknown>,
      getPublicAssetUrl((updated as Record<string, unknown>).photo_path as string | null)
    );
    const token = createStudentSessionToken({
      schoolId,
      schoolSlug: ctx.school.slug,
      studentId: sanitized.id,
    });
    const res = NextResponse.json({
      ok: true,
      data: {
        student: sanitized,
        school: {
          name: ctx.school.name,
          secondary_name: ctx.school.secondary_name,
          motto: ctx.settings.motto,
          address: ctx.settings.campus_address,
          phone: ctx.settings.phone_primary,
          logo_url: getPublicAssetUrl(ctx.settings.logo_path),
        },
      },
    });
    attachStudentSessionCookie(res, token);
    return res;
  }

  if (input.action === 'login') {
    if (!existingHash) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'PORTAL_NOT_ACTIVATED',
            message:
              'Your personal student portal has not been created yet. Switch to "Create My Portal" to activate it.',
          },
        },
        { status: 403 }
      );
    }
    if (!verifyStudentPortalPassword(input.password, existingHash)) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Incorrect Admission Number or password.',
          },
        },
        { status: 401 }
      );
    }

    const sanitized = sanitizeStudentRowForClient(
      row,
      getPublicAssetUrl(row.photo_path as string | null)
    );
    const token = createStudentSessionToken({
      schoolId,
      schoolSlug: ctx.school.slug,
      studentId: sanitized.id,
    });
    const res = NextResponse.json({
      ok: true,
      data: {
        student: sanitized,
        school: {
          name: ctx.school.name,
          secondary_name: ctx.school.secondary_name,
          motto: ctx.settings.motto,
          address: ctx.settings.campus_address,
          phone: ctx.settings.phone_primary,
          logo_url: getPublicAssetUrl(ctx.settings.logo_path),
        },
      },
    });
    attachStudentSessionCookie(res, token);
    return res;
  }

  // action === 'reset_password'
  const phoneOk = storedPhone.trim()
    ? phonesMatch(storedPhone, input.verification_contact)
    : false;
  const emailRequired = Boolean(storedEmail.trim());
  const emailOk = emailRequired
    ? emailsMatch(storedEmail, input.verification_email || input.verification_contact)
    : true;

  if (!phoneOk || !emailOk) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'VERIFICATION_FAILED',
          message: emailRequired
            ? 'Both the registered Parent/Guardian phone number and email are required to reset your password.'
            : 'Enter the registered Parent/Guardian phone number to reset your password.',
        },
      },
      { status: 403 }
    );
  }

  const newHash = hashStudentPortalPassword(input.password);
  const { data: updated, error } = await client
    .from('students')
    .update({
      portal_password_hash: newHash,
      updated_at: new Date().toISOString(),
    })
    .eq('id', String(row.id))
    .eq('school_id', schoolId)
    .select('*')
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { ok: false, error: { code: 'DB_ERROR', message: 'Could not reset password.' } },
      { status: 500 }
    );
  }

  await writeAuditLog({
    schoolId,
    actorUserId: null,
    action: 'student.portal_password_reset',
    targetTable: 'students',
    targetId: String(row.id),
  });

  const sanitized = sanitizeStudentRowForClient(
    updated as Record<string, unknown>,
    getPublicAssetUrl((updated as Record<string, unknown>).photo_path as string | null)
  );
  const token = createStudentSessionToken({
    schoolId,
    schoolSlug: ctx.school.slug,
    studentId: sanitized.id,
  });
  const res = NextResponse.json({
    ok: true,
    data: {
      student: sanitized,
      school: {
        name: ctx.school.name,
        secondary_name: ctx.school.secondary_name,
        motto: ctx.settings.motto,
        address: ctx.settings.campus_address,
        phone: ctx.settings.phone_primary,
        logo_url: getPublicAssetUrl(ctx.settings.logo_path),
      },
    },
  });
  attachStudentSessionCookie(res, token);
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true, data: { logged_out: true } });
  clearStudentSessionCookie(res);
  return res;
}
