import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { verifyTurnstileToken } from '@/lib/security/turnstile';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { enqueueNotification } from '@/lib/notifications/outbox';
import { upsertCrmLead } from '@/lib/crm/leads';

const tourSchema = z.object({
  school_slug: z.string().trim().min(2).max(80),
  parent_name: z.string().trim().min(2, 'Enter your full name.').max(140),
  parent_email: z.string().trim().email('Enter a valid email address.'),
  parent_phone: z.string().trim().min(6, 'Enter a phone number.').max(40),
  preferred_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid tour date.'),
  preferred_time: z.string().trim().max(40).default('10:00 AM'),
  section_interest: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  turnstile_token: z.string().optional().default(''),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON.' } }, { status: 400 });
  }

  const parsed = tourSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: 'VALIDATION', message: parsed.error.issues[0]?.message || 'Check tour details.' } },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const ctx = await getCurrentSchool(input.school_slug);
  if (!ctx) {
    return NextResponse.json({ ok: false, error: { code: 'SCHOOL_NOT_FOUND', message: 'School not found.' } }, { status: 404 });
  }

  const rate = await checkRateLimit({ schoolId: ctx.school.id, action: 'campus_tour', ip, limit: 8 });
  if (!rate.allowed) {
    return NextResponse.json({ ok: false, error: { code: 'RATE_LIMITED', message: 'Too many requests. Wait a minute.' } }, { status: 429 });
  }

  const turnstileOk = await verifyTurnstileToken(input.turnstile_token, ip);
  if (!turnstileOk) {
    return NextResponse.json({ ok: false, error: { code: 'BOT_CHECK_FAILED', message: 'Verification failed.' } }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const cleanName = sanitizePlainText(input.parent_name, 140);
  const cleanEmail = input.parent_email.toLowerCase();
  const cleanPhone = sanitizePlainText(input.parent_phone, 40);
  const cleanSection = sanitizePlainText(input.section_interest, 120);
  const cleanNotes = sanitizePlainText(input.notes, 500);

  const { data: inserted, error } = await admin
    .from('campus_tours')
    .insert({
      school_id: ctx.school.id,
      parent_name: cleanName,
      parent_email: cleanEmail,
      parent_phone: cleanPhone,
      preferred_date: input.preferred_date,
      preferred_time: sanitizePlainText(input.preferred_time || '10:00 AM', 40),
      section_interest: cleanSection,
      notes: cleanNotes,
      status: 'scheduled',
    })
    .select('id')
    .single();

  if (error || !inserted) {
    return NextResponse.json({ ok: false, error: { code: 'DB_ERROR', message: 'Could not schedule campus tour.' } }, { status: 500 });
  }

  await upsertCrmLead({
    schoolId: ctx.school.id,
    email: cleanEmail,
    fullName: cleanName,
    phone: cleanPhone,
    segment: 'prospective_parent_tour',
    tags: ['campus-tour', cleanSection],
    stage: 'engaged',
    source: 'campus_tour',
    metadata: {
      preferred_date: input.preferred_date,
      preferred_time: input.preferred_time || '10:00 AM',
      section_interest: cleanSection,
    },
  });

  await enqueueNotification({
    schoolId: ctx.school.id,
    channel: 'email',
    recipient: cleanEmail,
    template: 'campus_tour_booked',
    payload: {
      school_name: ctx.school.name,
      school_slug: ctx.school.slug,
      parent_name: cleanName,
      preferred_date: input.preferred_date,
      preferred_time: input.preferred_time || '10:00 AM',
      section_interest: cleanSection,
    },
    idempotencyKey: `tour:${inserted.id}:parent`,
    sendNow: true,
  });

  if (ctx.settings.contact_email) {
    await enqueueNotification({
      schoolId: ctx.school.id,
      channel: 'email',
      recipient: ctx.settings.contact_email.toLowerCase(),
      template: 'campus_tour_school_alert',
      payload: {
        school_name: ctx.school.name,
        parent_name: cleanName,
        parent_email: cleanEmail,
        parent_phone: cleanPhone,
        preferred_date: input.preferred_date,
        preferred_time: input.preferred_time || '10:00 AM',
        section_interest: cleanSection,
        notes: cleanNotes,
      },
      idempotencyKey: `tour:${inserted.id}:school`,
      sendNow: true,
    });
  }

  return NextResponse.json({ ok: true, data: { id: inserted.id } }, { status: 201 });
}
