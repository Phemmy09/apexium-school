import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { paymentInitSchema } from '@/lib/validation/schemas';
import { getPublicEnv } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { initializePaystackTransaction } from '@/lib/payments/paystack';
import { logEvent } from '@/lib/security/logger';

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

  const parsed = paymentInitSchema.safeParse(rawJson);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Invalid payment fields.',
        },
      },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const ctx = await getCurrentSchool(input.school_slug);
  if (!ctx || (ctx.school.status !== 'active' && ctx.school.status !== 'trial')) {
    return NextResponse.json(
      { ok: false, error: { code: 'SCHOOL_NOT_FOUND', message: 'School not found.' } },
      { status: 404 }
    );
  }

  const schoolId = ctx.school.id;
  const rate = await checkRateLimit({ schoolId, action: 'payment_init', ip, limit: 10 });
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: 'RATE_LIMITED', message: 'Too many payment attempts.' } },
      { status: 429 }
    );
  }

  const admin = createSupabaseAdminClient();

  // Derive expected amount strictly server-side from fee_items (never trust client amounts)
  const { data: feeItem } = await admin
    .from('fee_items')
    .select('id, amount_kobo, levy_kobo')
    .eq('id', input.fee_item_id)
    .eq('school_id', schoolId)
    .eq('is_active', true)
    .is('deleted_at', null)
    .maybeSingle();

  if (!feeItem) {
    return NextResponse.json(
      { ok: false, error: { code: 'FEE_NOT_FOUND', message: 'Selected fee item is unavailable.' } },
      { status: 404 }
    );
  }

  const expectedAmountKobo = Number(feeItem.amount_kobo) + Number(feeItem.levy_kobo);
  const reference = `PAY-${ctx.school.slug.slice(0, 8).toUpperCase()}-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const { data: paymentRow, error: insertErr } = await admin
    .from('payments')
    .insert({
      school_id: schoolId,
      fee_item_id: feeItem.id,
      reference,
      payer_name: sanitizePlainText(input.payer_name, 120),
      payer_email: input.payer_email.toLowerCase(),
      payer_phone: input.payer_phone,
      student_name: sanitizePlainText(input.student_name, 140),
      student_class: sanitizePlainText(input.student_class, 80),
      expected_amount_kobo: expectedAmountKobo,
      status: 'pending',
    })
    .select('id, reference')
    .single();

  if (insertErr || !paymentRow) {
    logEvent('error', 'payment_row_create_failed', { schoolId, code: insertErr?.code });
    return NextResponse.json(
      { ok: false, error: { code: 'DB_ERROR', message: 'Unable to initialize payment record.' } },
      { status: 500 }
    );
  }

  try {
    const callbackUrl = `${getPublicEnv().NEXT_PUBLIC_SITE_URL}/s/${ctx.school.slug}/portal?payment_ref=${encodeURIComponent(reference)}#fees`;
    const paystack = await initializePaystackTransaction({
      email: input.payer_email.toLowerCase(),
      amountKobo: expectedAmountKobo,
      reference,
      callbackUrl,
      subaccount: ctx.settings.paystack_subaccount_code || undefined,
      metadata: {
        school_id: schoolId,
        payment_id: paymentRow.id,
        fee_item_id: feeItem.id,
      },
    });

    return NextResponse.json({
      ok: true,
      data: {
        reference: paystack.reference,
        authorization_url: paystack.authorization_url,
      },
    });
  } catch (err) {
    logEvent('error', 'paystack_init_failed', { schoolId, targetId: paymentRow.id });
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'PAYSTACK_ERROR',
          message: err instanceof Error ? err.message : 'Paystack initialization failed.',
        },
      },
      { status: 502 }
    );
  }
}
