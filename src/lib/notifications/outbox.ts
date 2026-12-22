import 'server-only';
import { Resend } from 'resend';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createLocalPreviewClient, isLocalPreviewMode } from '@/lib/tenant/local-preview';
import { logEvent } from '@/lib/security/logger';

export interface EnqueueNotificationInput {
  schoolId: string;
  channel: 'email' | 'sms';
  recipient: string;
  template: string;
  payload: Record<string, string | number>;
  idempotencyKey: string;
}

const DAILY_SMS_CAP_DEFAULT = 500;
const MAX_OUTBOX_ATTEMPTS = 5;

/**
 * Queue email/SMS notification in notifications_outbox rather than sending inline.
 */
export async function enqueueNotification(input: EnqueueNotificationInput): Promise<void> {
  const admin = isLocalPreviewMode()
    ? createLocalPreviewClient(input.schoolId)
    : createSupabaseAdminClient();
  const { error } = await admin.from('notifications_outbox').upsert(
    {
      school_id: input.schoolId,
      channel: input.channel,
      recipient: input.recipient,
      template: input.template,
      payload: input.payload,
      status: 'pending',
      idempotency_key: input.idempotencyKey,
    },
    { onConflict: 'idempotency_key', ignoreDuplicates: true }
  );

  if (error) {
    logEvent('error', 'outbox_enqueue_failed', {
      schoolId: input.schoolId,
      code: error.code,
    });
  }
}

function renderTemplate(template: string, payload: Record<string, unknown>): { subject: string; text: string } {
  const schoolName = String(payload.school_name ?? 'School Office');
  switch (template) {
    case 'admission_received':
      return {
        subject: `Application Received (${String(payload.application_number ?? '')}) — ${schoolName}`,
        text: `Dear Parent/Guardian,\n\nYour admission application (${String(payload.application_number ?? '')}) for ${schoolName} has been received.\n\nKeep your reference code and registered phone number to track your status online.`,
      };
    case 'payment_receipt':
      return {
        subject: `Fee Payment Receipt (${String(payload.reference ?? '')}) — ${schoolName}`,
        text: `Dear Parent/Guardian,\n\nYour school fee payment of ${String(payload.amount_formatted ?? '')} with reference ${String(payload.reference ?? '')} has been confirmed.\n\nThank you.`,
      };
    case 'payment_needs_review':
      return {
        subject: `Payment Amount Mismatch Alert (${String(payload.reference ?? '')})`,
        text: `A payment (${String(payload.reference ?? '')}) settled with an amount different from the expected fee schedule and is marked needs_review in the Admin Dashboard.`,
      };
    default:
      return {
        subject: `Notification — ${schoolName}`,
        text: `You have a new update from ${schoolName}.`,
      };
  }
}

async function sendEmailViaResend(to: string, subject: string, text: string): Promise<void> {
  const env = getServerEnv();
  if (!env.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY not configured');
  }
  const resend = new Resend(env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: env.EMAIL_FROM,
    to,
    subject,
    text,
  });
  if (error) {
    throw new Error(error.message);
  }
}

async function sendSmsViaTermii(to: string, text: string): Promise<void> {
  const env = getServerEnv();
  if (!env.TERMII_API_KEY) {
    throw new Error('TERMII_API_KEY not configured');
  }
  const res = await fetch('https://api.ng.termii.com/api/sms/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to: to.replace(/^\+/, ''),
      from: env.TERMII_SENDER_ID,
      sms: text.slice(0, 300),
      type: 'plain',
      channel: 'generic',
      api_key: env.TERMII_API_KEY,
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    throw new Error(`Termii SMS error: HTTP ${res.status}`);
  }
}

/**
 * Process pending notifications_outbox rows in bounded batches with exponential backoff.
 */
export async function processOutboxBatch(limit = 25): Promise<{ sent: number; failed: number }> {
  const admin = createSupabaseAdminClient();
  const nowIso = new Date().toISOString();

  const { data: rows, error } = await admin
    .from('notifications_outbox')
    .select('id, school_id, channel, recipient, template, payload, attempts')
    .in('status', ['pending', 'failed'])
    .lte('next_attempt_at', nowIso)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error || !rows) return { sent: 0, failed: 0 };

  let sent = 0;
  let failed = 0;

  for (const row of rows) {
    try {
      if (row.channel === 'sms') {
        const dayStart = new Date();
        dayStart.setUTCHours(0, 0, 0, 0);
        const { count } = await admin
          .from('notifications_outbox')
          .select('id', { count: 'exact', head: true })
          .eq('school_id', row.school_id)
          .eq('channel', 'sms')
          .eq('status', 'sent')
          .gte('updated_at', dayStart.toISOString());

        if ((count ?? 0) >= DAILY_SMS_CAP_DEFAULT) {
          throw new Error('Daily per-school SMS cap reached');
        }
      }

      const rendered = renderTemplate(row.template, (row.payload as Record<string, unknown>) ?? {});
      if (row.channel === 'email') {
        await sendEmailViaResend(row.recipient, rendered.subject, rendered.text);
      } else {
        await sendSmsViaTermii(row.recipient, rendered.text);
      }

      await admin
        .from('notifications_outbox')
        .update({ status: 'sent', attempts: row.attempts + 1, last_error: null })
        .eq('id', row.id)
        .eq('school_id', row.school_id);
      sent += 1;
    } catch (err) {
      const nextAttempts = row.attempts + 1;
      const isDead = nextAttempts >= MAX_OUTBOX_ATTEMPTS;
      const backoffMs = Math.min(3600_000, 30_000 * 2 ** row.attempts);
      const nextAttemptAt = new Date(Date.now() + backoffMs).toISOString();

      await admin
        .from('notifications_outbox')
        .update({
          status: isDead ? 'dead_letter' : 'failed',
          attempts: nextAttempts,
          next_attempt_at: nextAttemptAt,
          last_error: err instanceof Error ? err.message.slice(0, 300) : 'Send failed',
        })
        .eq('id', row.id)
        .eq('school_id', row.school_id);
      failed += 1;
    }
  }

  return { sent, failed };
}
