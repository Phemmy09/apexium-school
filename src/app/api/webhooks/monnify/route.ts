import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getServerEnv } from '@/lib/env';
import { verifyMonnifySignatureWithSecret } from '@/lib/payments/monnify-signature';
import { enqueueNotification } from '@/lib/notifications/outbox';
import { writeAuditLog } from '@/lib/security/audit';
import { formatNaira } from '@/lib/format';
import { logEvent } from '@/lib/security/logger';

interface MonnifyWebhookPayload {
  eventType?: string;
  eventData?: {
    transactionReference?: string;
    paymentReference?: string;
    amountPaid?: number;
    paymentMethod?: string;
    paidOn?: string;
    paymentStatus?: string;
  };
}

/**
 * Idempotent Monnify webhook handler (HMAC SHA-512 over raw body).
 * Marks matching payments & invoices paid and triggers printable receipt generation.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get('monnify-signature');
  const secret = getServerEnv().MONNIFY_SECRET_KEY;

  if (!verifyMonnifySignatureWithSecret(rawBody, signature, secret)) {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_SIGNATURE', message: 'Monnify signature mismatch.' } },
      { status: 401 }
    );
  }

  let payload: MonnifyWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as MonnifyWebhookPayload;
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_JSON', message: 'Malformed webhook JSON.' } },
      { status: 400 }
    );
  }

  const eventType = payload.eventType ?? 'unknown';
  const reference = payload.eventData?.paymentReference || payload.eventData?.transactionReference || '';
  const providerEventId = `monnify:${eventType}:${String(payload.eventData?.transactionReference ?? reference)}`;

  if (!reference) {
    return NextResponse.json({ ok: true, data: { ignored: true } });
  }

  const admin = createSupabaseAdminClient();
  const { data: existingEvent } = await admin
    .from('webhook_events')
    .select('id, processed_at')
    .eq('provider_event_id', providerEventId)
    .maybeSingle();

  if (existingEvent?.processed_at) {
    return NextResponse.json({ ok: true, data: { duplicate: true } });
  }

  const { data: payment } = await admin
    .from('payments')
    .select('id, school_id, invoice_id, payer_email, expected_amount_kobo, status')
    .eq('reference', reference)
    .maybeSingle();

  await admin.from('webhook_events').upsert(
    {
      provider: 'monnify',
      provider_event_id: providerEventId,
      school_id: payment?.school_id ?? null,
      event_type: eventType,
      payload: payload as unknown as Record<string, unknown>,
    },
    { onConflict: 'provider_event_id', ignoreDuplicates: true }
  );

  if (!payment) {
    logEvent('warn', 'monnify_payment_not_found', { targetId: reference });
    return NextResponse.json({ ok: true, data: { unmatched: true } });
  }

  if (eventType === 'SUCCESSFUL_TRANSACTION' && payload.eventData?.paymentStatus === 'PAID') {
    const paidAmountKobo = Math.round(Number(payload.eventData?.amountPaid ?? 0) * 100);
    const amountMatches = paidAmountKobo === Number(payment.expected_amount_kobo);
    const nextStatus = amountMatches ? 'paid' : 'needs_review';

    if (payment.status !== 'paid') {
      await admin
        .from('payments')
        .update({
          status: nextStatus,
          paid_amount_kobo: paidAmountKobo,
          payment_method: 'monnify',
          channel: payload.eventData?.paymentMethod ?? 'monnify',
          paid_at: payload.eventData?.paidOn ?? new Date().toISOString(),
        })
        .eq('id', payment.id)
        .eq('school_id', payment.school_id);

      if (amountMatches) {
        await admin.rpc('apply_payment_to_invoice', {
          p_school_id: payment.school_id,
          p_payment_id: payment.id,
        });
      }

      await enqueueNotification({
        schoolId: payment.school_id,
        channel: 'email',
        recipient: payment.payer_email,
        template: amountMatches ? 'payment_receipt' : 'payment_needs_review',
        payload: {
          school_name: 'School Bursary',
          reference,
          amount_formatted: formatNaira(paidAmountKobo),
        },
        idempotencyKey: `monnify:${payment.id}:${nextStatus}`,
      });

      await writeAuditLog({
        schoolId: payment.school_id,
        action: `monnify.${nextStatus}`,
        targetTable: 'payments',
        targetId: payment.id,
      });
    }
  }

  await admin
    .from('webhook_events')
    .update({ processed_at: new Date().toISOString() })
    .eq('provider_event_id', providerEventId);

  return NextResponse.json({ ok: true, data: { processed: true } });
}
