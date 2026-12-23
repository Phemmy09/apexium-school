import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { verifyPaystackSignature } from '@/lib/payments/paystack';
import { enqueueNotification } from '@/lib/notifications/outbox';
import { writeAuditLog } from '@/lib/security/audit';
import { formatNaira } from '@/lib/format';
import { logEvent } from '@/lib/security/logger';

interface PaystackWebhookPayload {
  event?: string;
  data?: {
    id?: number | string;
    reference?: string;
    amount?: number;
    channel?: string;
    paid_at?: string;
    metadata?: {
      school_id?: string;
    };
  };
}

/**
 * Idempotent Paystack webhook handler (CLAUDE.md Section 10).
 * Reads raw body before parsing, verifies HMAC SHA-512, logs webhook_events,
 * flags amount mismatches as needs_review, and pushes receipts to outbox.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get('x-paystack-signature');

  if (!verifyPaystackSignature(rawBody, signature)) {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_SIGNATURE', message: 'Signature mismatch.' } },
      { status: 401 }
    );
  }

  let payload: PaystackWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as PaystackWebhookPayload;
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_JSON', message: 'Malformed webhook JSON.' } },
      { status: 400 }
    );
  }

  const eventType = payload.event ?? 'unknown';
  const reference = payload.data?.reference ?? '';
  const providerEventId = `${eventType}:${String(payload.data?.id ?? reference)}`;

  if (!reference) {
    return NextResponse.json({ ok: true, data: { ignored: true } });
  }

  const admin = createSupabaseAdminClient();

  // Check idempotency via webhook_events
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
    .select('id, school_id, payer_email, expected_amount_kobo, status')
    .eq('reference', reference)
    .maybeSingle();

  await admin.from('webhook_events').upsert(
    {
      provider: 'paystack',
      provider_event_id: providerEventId,
      school_id: payment?.school_id ?? null,
      event_type: eventType,
      payload: payload as unknown as Record<string, unknown>,
    },
    { onConflict: 'provider_event_id', ignoreDuplicates: true }
  );

  if (!payment) {
    logEvent('warn', 'webhook_payment_not_found', { targetId: reference });
    return NextResponse.json({ ok: true, data: { unmatched: true } });
  }

  if (eventType === 'charge.success') {
    const paidAmountKobo = Number(payload.data?.amount ?? 0);
    const amountMatches = paidAmountKobo === Number(payment.expected_amount_kobo);
    const nextStatus = amountMatches ? 'paid' : 'needs_review';

    // Idempotent transition: if already paid, do not overwrite
    if (payment.status !== 'paid') {
      await admin
        .from('payments')
        .update({
          status: nextStatus,
          paid_amount_kobo: paidAmountKobo,
          channel: payload.data?.channel ?? null,
          paid_at: payload.data?.paid_at ?? new Date().toISOString(),
        })
        .eq('id', payment.id)
        .eq('school_id', payment.school_id);

      await admin.from('payment_events').insert({
        school_id: payment.school_id,
        payment_id: payment.id,
        event_type: eventType,
        payload: {
          expected_amount_kobo: payment.expected_amount_kobo,
          paid_amount_kobo: paidAmountKobo,
          next_status: nextStatus,
        },
      });

      const { data: schoolRow } = await admin
        .from('schools')
        .select('name, slug')
        .eq('id', payment.school_id)
        .maybeSingle();

      if (amountMatches) {
        await admin.rpc('apply_payment_to_invoice', {
          p_school_id: payment.school_id,
          p_payment_id: payment.id,
        });

        await enqueueNotification({
          schoolId: payment.school_id,
          channel: 'email',
          recipient: payment.payer_email,
          template: 'payment_receipt',
          payload: {
            school_name: schoolRow?.name ?? 'School',
            school_slug: schoolRow?.slug ?? '',
            reference,
            amount_formatted: formatNaira(paidAmountKobo),
          },
          idempotencyKey: `payment:${payment.id}:receipt`,
          sendNow: true,
        });
      } else {
        const { data: settingsRow } = await admin
          .from('school_settings')
          .select('contact_email')
          .eq('school_id', payment.school_id)
          .maybeSingle();

        if (settingsRow?.contact_email) {
          await enqueueNotification({
            schoolId: payment.school_id,
            channel: 'email',
            recipient: settingsRow.contact_email,
            template: 'payment_needs_review',
            payload: {
              school_name: schoolRow?.name ?? 'School',
              reference,
            },
            idempotencyKey: `payment:${payment.id}:mismatch`,
          });
        }
      }

      await writeAuditLog({
        schoolId: payment.school_id,
        action: `payment.${nextStatus}`,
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
