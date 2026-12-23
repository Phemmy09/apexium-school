import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { verifyPaystackSignature } from '@/lib/payments/paystack';
import { enqueueNotification, getPlatformInfoEmail } from '@/lib/notifications/outbox';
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
    customer?: { email?: string; phone?: string; customer_code?: string };
    authorization?: {
      authorization_code?: string;
      reusable?: boolean;
      receiver_bank_account_number?: string;
      receiver_bank?: string;
    };
    metadata?: {
      school_id?: string;
      billing_type?: string;
      tier_id?: string;
      billing_cycle?: string;
      duration_days?: number;
      ai_credit_pack?: string;
      ai_credits_grant?: number;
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

  // Handle SaaS Platform Subscription payments (settles 100% to Apexium owner account)
  const { data: subRow } = await admin
    .from('platform_subscriptions')
    .select('id, school_id, status, student_count, teacher_count, campus_count, ai_credit_pack, amount_kobo')
    .eq('reference', reference)
    .maybeSingle();

  if (subRow && eventType === 'charge.success' && subRow.status !== 'paid') {
    const now = new Date();
    const durationDays = Number(payload.data?.metadata?.duration_days ?? 30);
    const periodEnd = new Date(now.getTime() + durationDays * 86_400_000);
    const authCode =
      payload.data?.authorization?.reusable && payload.data?.authorization?.authorization_code
        ? String(payload.data.authorization.authorization_code)
        : '';
    const customerCode = String(payload.data?.customer?.customer_code ?? '');

    await admin
      .from('platform_subscriptions')
      .update({
        status: 'paid',
        paystack_authorization_code: authCode,
        paystack_customer_code: customerCode,
        billing_period_start: now.toISOString(),
        billing_period_end: periodEnd.toISOString(),
        paid_at: payload.data?.paid_at ?? now.toISOString(),
      })
      .eq('id', subRow.id);

    await admin
      .from('schools')
      .update({ status: 'active', renews_on: periodEnd.toISOString() })
      .eq('id', subRow.school_id);

    const grantCredits = Number(payload.data?.metadata?.ai_credits_grant ?? 1000);
    const { data: stRow } = await admin
      .from('school_settings')
      .select('ai_token_balance, leadership_email, contact_email')
      .eq('school_id', subRow.school_id)
      .maybeSingle();

    await admin
      .from('school_settings')
      .update({
        ai_token_balance: Number(stRow?.ai_token_balance ?? 0) + grantCredits,
        ai_credit_pack: subRow.ai_credit_pack,
      })
      .eq('school_id', subRow.school_id);

    const { data: schRow } = await admin
      .from('schools')
      .select('name')
      .eq('id', subRow.school_id)
      .maybeSingle();

    const paidAmountFormatted = formatNaira(Number(payload.data?.amount ?? subRow.amount_kobo));
    const ownerEmail = String(stRow?.leadership_email || stRow?.contact_email || '').toLowerCase();

    if (ownerEmail) {
      await enqueueNotification({
        schoolId: String(subRow.school_id),
        channel: 'email',
        recipient: ownerEmail,
        template: 'subscription_receipt',
        payload: {
          school_name: schRow?.name ?? 'School',
          amount_formatted: paidAmountFormatted,
          reference,
          ai_credit_pack: String(subRow.ai_credit_pack),
          next_renewal_date: periodEnd.toISOString().slice(0, 10),
        },
        idempotencyKey: `sub_receipt:${subRow.id}:owner`,
        sendNow: true,
      });
    }

    await enqueueNotification({
      schoolId: String(subRow.school_id),
      channel: 'email',
      recipient: getPlatformInfoEmail(),
      template: 'subscription_paid_owner_alert',
      payload: {
        school_name: schRow?.name ?? 'School',
        amount_formatted: paidAmountFormatted,
        reference,
        breakdown: `${subRow.student_count} students, ${subRow.teacher_count} teachers, ${subRow.campus_count} campus(es), AI pack: ${subRow.ai_credit_pack}`,
      },
      idempotencyKey: `sub_receipt:${subRow.id}:platform`,
      sendNow: true,
    });

    await admin.from('webhook_events').upsert(
      {
        provider: 'paystack',
        provider_event_id: providerEventId,
        school_id: subRow.school_id,
        event_type: eventType,
        payload: payload as unknown as Record<string, unknown>,
        processed_at: now.toISOString(),
      },
      { onConflict: 'provider_event_id' }
    );

    return NextResponse.json({ ok: true, data: { subscription_activated: true } });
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
    // Attempt Dedicated Virtual Account (DVA) auto-reconciliation by receiver account number
    const receiverAcct = payload.data?.authorization?.receiver_bank_account_number?.trim() ?? '';
    if (eventType === 'charge.success' && receiverAcct) {
      const { data: dva } = await admin
        .from('student_virtual_accounts')
        .select('school_id, student_id')
        .eq('account_number', receiverAcct)
        .maybeSingle();

      if (dva) {
        const paidAmountKobo = Number(payload.data?.amount ?? 0);
        const { data: inv } = await admin
          .from('invoices')
          .select('id, balance_kobo')
          .eq('school_id', dva.school_id)
          .eq('student_id', dva.student_id)
          .in('status', ['issued', 'partially_paid'])
          .gt('balance_kobo', 0)
          .order('due_date', { ascending: true })
          .limit(1)
          .maybeSingle();

        const { data: stu } = await admin
          .from('students')
          .select('first_name, last_name, guardian_email, guardian_phone')
          .eq('id', dva.student_id)
          .eq('school_id', dva.school_id)
          .maybeSingle();

        const payerEmail =
          String(stu?.guardian_email ?? payload.data?.customer?.email ?? 'parent@school.ng').toLowerCase();

        const { data: insertedPay } = await admin
          .from('payments')
          .insert({
            school_id: dva.school_id,
            invoice_id: inv?.id ?? null,
            student_id: dva.student_id,
            reference,
            provider: 'paystack',
            payment_method: 'bank_transfer',
            payer_name: `${stu?.first_name ?? ''} ${stu?.last_name ?? ''}`.trim() || 'Virtual Account Transfer',
            payer_email: payerEmail,
            payer_phone: String(stu?.guardian_phone ?? payload.data?.customer?.phone ?? '+2348000000000'),
            expected_amount_kobo: paidAmountKobo,
            paid_amount_kobo: paidAmountKobo,
            channel: 'dedicated_nuban',
            status: 'paid',
            paid_at: payload.data?.paid_at ?? new Date().toISOString(),
          })
          .select('id')
          .single();

        if (insertedPay) {
          await admin.rpc('apply_payment_to_invoice', {
            p_school_id: dva.school_id,
            p_payment_id: insertedPay.id,
          });
          const { data: sch } = await admin
            .from('schools')
            .select('name, slug')
            .eq('id', dva.school_id)
            .maybeSingle();

          await enqueueNotification({
            schoolId: dva.school_id,
            channel: 'email',
            recipient: payerEmail,
            template: 'payment_receipt',
            payload: {
              school_name: sch?.name ?? 'School',
              school_slug: sch?.slug ?? '',
              reference,
              amount_formatted: formatNaira(paidAmountKobo),
            },
            idempotencyKey: `payment:${insertedPay.id}:dva_receipt`,
            sendNow: true,
          });
        }

        await admin
          .from('webhook_events')
          .update({ processed_at: new Date().toISOString() })
          .eq('provider_event_id', providerEventId);

        return NextResponse.json({ ok: true, data: { dva_reconciled: true } });
      }
    }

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
