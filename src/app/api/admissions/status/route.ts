import { NextResponse, type NextRequest } from 'next/server';
import { admissionStatusLookupSchema } from '@/lib/validation/schemas';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createLocalPreviewClient, isLocalPreviewMode } from '@/lib/tenant/local-preview';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { checkRateLimit } from '@/lib/security/rate-limit';

export async function POST(req: NextRequest) {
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

  const parsed = admissionStatusLookupSchema.safeParse(rawJson);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Enter both reference code and phone number.',
        },
      },
      { status: 400 }
    );
  }

  const ctx = await getCurrentSchool(parsed.data.school_slug);
  if (!ctx) {
    return NextResponse.json(
      { ok: false, error: { code: 'SCHOOL_NOT_FOUND', message: 'School not found.' } },
      { status: 404 }
    );
  }

  const rate = await checkRateLimit({
    schoolId: ctx.school.id,
    action: 'admission_status_lookup',
    ip,
    limit: 15,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: 'RATE_LIMITED', message: 'Too many lookup attempts.' } },
      { status: 429 }
    );
  }

  const admin = isLocalPreviewMode()
    ? createLocalPreviewClient(ctx.school.id)
    : createSupabaseAdminClient();
  const { data } = await admin
    .from('admission_applications')
    .select('application_number, section, class_applying, status, staff_notes')
    .eq('school_id', ctx.school.id)
    .eq('application_number', parsed.data.application_number.toUpperCase())
    .eq('parent_phone', parsed.data.parent_phone)
    .is('deleted_at', null)
    .maybeSingle();

  if (!data) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'NOT_FOUND',
          message: 'No application matched that reference code and phone number.',
        },
      },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, data });
}
