import { revalidatePath } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentSchool, getPublicAssetUrl } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';
import { isLocalPreviewMode } from '@/lib/tenant/local-preview';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { normalizeNigerianPhone } from '@/lib/format';
import { writeAuditLog } from '@/lib/security/audit';
import { upsertCrmLead } from '@/lib/crm/leads';
import { getMonthDayInTimezone, isBirthdayOnDate } from '@/lib/birthdays';
import {
  BLOOD_GROUPS,
  GENOTYPES,
  normalizeIsoDateOrNull,
  sanitizeStudentRowForClient,
} from '@/lib/students/standards';
import { getStudentPortalSession } from '@/lib/students/session';
import type { StudentDocumentItem } from '@/lib/ledger/types';

const updateProfileSchema = z.object({
  other_name: z.string().trim().max(100).optional(),
  date_of_birth: z.string().trim().max(20).nullable().optional(),
  blood_group: z.enum(BLOOD_GROUPS).optional(),
  genotype: z.enum(GENOTYPES).optional(),
  home_address: z.string().trim().max(300).optional(),
  medical_notes: z.string().trim().max(500).optional(),
  guardian_name: z.string().trim().max(120).optional(),
  guardian_phone: z.string().trim().max(40).optional(),
  guardian_email: z.string().trim().max(160).optional(),
  guardian_date_of_birth: z.string().trim().max(20).nullable().optional(),
  emergency_contact_phone: z.string().trim().max(40).optional(),
  student_email: z.string().trim().max(160).optional(),
});

async function attachSignedDocumentUrls(
  client: Awaited<ReturnType<typeof getDbForSchool>>['client'],
  schoolId: string,
  docs: StudentDocumentItem[]
): Promise<StudentDocumentItem[]> {
  if (isLocalPreviewMode() || docs.length === 0) return docs;
  return Promise.all(
    docs.map(async (doc) => {
      if (!doc.storage_path.startsWith(`${schoolId}/`)) {
        return { ...doc, signed_url: null };
      }
      try {
        const { data } = await client.storage
          .from('school-private')
          .createSignedUrl(doc.storage_path, 3600);
        return { ...doc, signed_url: data?.signedUrl ?? null };
      } catch {
        return { ...doc, signed_url: null };
      }
    })
  );
}

export async function GET(req: NextRequest) {
  const schoolSlug = req.nextUrl.searchParams.get('school_slug')?.trim() || '';
  const session = getStudentPortalSession(req, schoolSlug || undefined);
  if (!session) {
    return NextResponse.json({ ok: true, data: null });
  }

  const ctx = await getCurrentSchool(session.schoolSlug);
  if (!ctx || ctx.school.id !== session.schoolId) {
    return NextResponse.json({ ok: true, data: null });
  }

  const { client, schoolId } = await getDbForSchool(ctx.school.id);
  const { data: student } = await client
    .from('students')
    .select('*')
    .eq('id', session.studentId)
    .eq('school_id', schoolId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!student) {
    return NextResponse.json({ ok: true, data: null });
  }

  const row = student as Record<string, unknown>;
  const sanitized = sanitizeStudentRowForClient(
    row,
    getPublicAssetUrl(row.photo_path as string | null)
  );
  const docsWithUrls = await attachSignedDocumentUrls(
    client,
    schoolId,
    sanitized.documents ?? []
  );

  const tzNow = getMonthDayInTimezone(new Date(), ctx.school.timezone);
  const isStudentBirthdayToday = isBirthdayOnDate(
    sanitized.date_of_birth,
    tzNow.year,
    tzNow.month,
    tzNow.day
  );
  const isGuardianBirthdayToday = isBirthdayOnDate(
    sanitized.guardian_date_of_birth,
    tzNow.year,
    tzNow.month,
    tzNow.day
  );

  return NextResponse.json({
    ok: true,
    data: {
      student: { ...sanitized, documents: docsWithUrls },
      birthdays: {
        isStudentBirthdayToday,
        isGuardianBirthdayToday,
      },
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
}

export async function PATCH(req: NextRequest) {
  const session = getStudentPortalSession(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: 'UNAUTHORIZED', message: 'Please sign in to your Student Portal first.' } },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON request.' } },
      { status: 400 }
    );
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'VALIDATION',
          message: parsed.error.issues[0]?.message || 'Please check the details entered.',
        },
      },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const emailCheck = (val: string | undefined) => {
    if (!val) return '';
    const trimmed = val.trim().toLowerCase();
    if (!trimmed) return '';
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : null;
  };

  const cleanGuardianEmail = emailCheck(input.guardian_email);
  const cleanStudentEmail = emailCheck(input.student_email);
  if (cleanGuardianEmail === null || cleanStudentEmail === null) {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_EMAIL', message: 'Please enter a valid email address.' } },
      { status: 400 }
    );
  }

  const updatePayload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.other_name !== undefined) {
    updatePayload.other_name = sanitizePlainText(input.other_name, 100);
  }
  if (input.date_of_birth !== undefined) {
    updatePayload.date_of_birth = normalizeIsoDateOrNull(input.date_of_birth);
  }
  if (input.guardian_date_of_birth !== undefined) {
    updatePayload.guardian_date_of_birth = normalizeIsoDateOrNull(input.guardian_date_of_birth);
  }
  if (input.blood_group !== undefined) {
    updatePayload.blood_group = input.blood_group;
  }
  if (input.genotype !== undefined) {
    updatePayload.genotype = input.genotype;
  }
  if (input.home_address !== undefined) {
    updatePayload.home_address = sanitizePlainText(input.home_address, 300);
  }
  if (input.medical_notes !== undefined) {
    updatePayload.medical_notes = sanitizePlainText(input.medical_notes, 500);
  }
  if (input.guardian_name !== undefined) {
    updatePayload.guardian_name = sanitizePlainText(input.guardian_name, 120);
  }
  if (input.guardian_phone !== undefined) {
    updatePayload.guardian_phone = input.guardian_phone
      ? normalizeNigerianPhone(input.guardian_phone)
      : '';
  }
  if (input.guardian_email !== undefined) {
    updatePayload.guardian_email = cleanGuardianEmail;
  }
  if (input.emergency_contact_phone !== undefined) {
    updatePayload.emergency_contact_phone = input.emergency_contact_phone
      ? normalizeNigerianPhone(input.emergency_contact_phone)
      : '';
  }
  if (input.student_email !== undefined) {
    updatePayload.student_email = cleanStudentEmail;
  }

  const { client, schoolId } = await getDbForSchool(session.schoolId);
  const { data: updated, error } = await client
    .from('students')
    .update(updatePayload)
    .eq('id', session.studentId)
    .eq('school_id', schoolId)
    .is('deleted_at', null)
    .select('*')
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { ok: false, error: { code: 'DB_ERROR', message: 'Could not save profile changes.' } },
      { status: 500 }
    );
  }

  const updatedRow = updated as Record<string, unknown>;
  const guardianEmailForCrm = String(updatedRow.guardian_email ?? '').trim().toLowerCase();
  if (guardianEmailForCrm && input.guardian_date_of_birth) {
    await upsertCrmLead({
      schoolId,
      email: guardianEmailForCrm,
      fullName: String(updatedRow.guardian_name ?? ''),
      phone: String(updatedRow.guardian_phone ?? ''),
      dateOfBirth: normalizeIsoDateOrNull(updatedRow.guardian_date_of_birth),
      segment: 'enrolled_parent',
      tags: ['portal-updated', String(updatedRow.class_name ?? '')],
      source: 'student_portal_profile',
    });
  }

  await writeAuditLog({
    schoolId,
    actorUserId: null,
    action: 'student.self_updated_profile',
    targetTable: 'students',
    targetId: session.studentId,
  });

  revalidatePath('/admin');
  revalidatePath(`/s/${session.schoolSlug}`);
  revalidatePath(`/s/${session.schoolSlug}/portal`);

  const sanitized = sanitizeStudentRowForClient(
    updatedRow,
    getPublicAssetUrl(updatedRow.photo_path as string | null)
  );
  const docsWithUrls = await attachSignedDocumentUrls(
    client,
    schoolId,
    sanitized.documents ?? []
  );

  return NextResponse.json({
    ok: true,
    data: { student: { ...sanitized, documents: docsWithUrls } },
  });
}
