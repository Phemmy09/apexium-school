import { NextResponse, type NextRequest } from 'next/server';
import { contactMessageSchema } from '@/lib/validation/schemas';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createLocalPreviewClient, isLocalPreviewMode } from '@/lib/tenant/local-preview';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { verifyTurnstileToken } from '@/lib/security/turnstile';
import { sanitizePlainText } from '@/lib/security/sanitize';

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

  const parsed = contactMessageSchema.safeParse(rawJson);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Please complete all required fields.',
        },
      },
      { status: 400 }
    );
  }

  const ctx = await getCurrentSchool(parsed.data.school_slug);
  if (!ctx || (ctx.school.status !== 'active' && ctx.school.status !== 'trial')) {
    return NextResponse.json(
      { ok: false, error: { code: 'SCHOOL_NOT_FOUND', message: 'School not found.' } },
      { status: 404 }
    );
  }

  const rate = await checkRateLimit({ schoolId: ctx.school.id, action: 'contact_submit', ip, limit: 8 });
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: 'RATE_LIMITED', message: 'Too many messages. Please wait.' } },
      { status: 429 }
    );
  }

  const turnstileOk = await verifyTurnstileToken(parsed.data.turnstile_token, ip);
  if (!turnstileOk) {
    return NextResponse.json(
      { ok: false, error: { code: 'BOT_CHECK_FAILED', message: 'Verification failed.' } },
      { status: 400 }
    );
  }

  const admin = isLocalPreviewMode()
    ? createLocalPreviewClient(ctx.school.id)
    : createSupabaseAdminClient();
  const { error } = await admin.from('contact_messages').insert({
    school_id: ctx.school.id,
    full_name: sanitizePlainText(parsed.data.full_name, 120),
    email: parsed.data.email.toLowerCase(),
    phone: sanitizePlainText(parsed.data.phone, 30),
    subject: sanitizePlainText(parsed.data.subject, 160),
    message: sanitizePlainText(parsed.data.message, 2500),
    status: 'unread',
  });

  if (error) {
    return NextResponse.json(
      { ok: false, error: { code: 'DB_ERROR', message: 'Could not save inquiry.' } },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, data: { received: true } }, { status: 201 });
}
