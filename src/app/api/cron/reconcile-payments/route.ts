import { NextResponse, type NextRequest } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { verifyPaystackTransaction } from '@/lib/payments/paystack';

/**
 * Daily Paystack reconciliation job for pending payments older than 1 hour (CLAUDE.md Section 10).
 */
export async function POST(req: NextRequest) {
  const cronSecret = getServerEnv().CRON_SECRET;
  const headerSecret = req.headers.get('x-cron-secret') || req.headers.get('authorization')?.replace('Bearer ', '');

  if (!cronSecret || headerSecret !== cronSecret) {
    return NextResponse.json(
      { ok: false, error: { code: 'UNAUTHORIZED', message: 'Invalid cron secret.' } },
      { status: 401 }
    );
  }

  const admin = createSupabaseAdminClient();
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  const { data: pendingRows } = await admin
    .from('payments')
    .select('id, school_id, reference, expected_amount_kobo')
    .eq('status', 'pending')
    .lt('created_at', oneHourAgo)
    .order('created_at', { ascending: true })
    .limit(25);

  let reconciled = 0;

  for (const row of pendingRows ?? []) {
    try {
      const verified = await verifyPaystackTransaction(row.reference);
      if (verified.status === 'success') {
        const matches = verified.amount === Number(row.expected_amount_kobo);
        await admin
          .from('payments')
          .update({
            status: matches ? 'paid' : 'needs_review',
            paid_amount_kobo: verified.amount,
            channel: verified.channel ?? null,
            paid_at: verified.paid_at ?? new Date().toISOString(),
          })
          .eq('id', row.id)
          .eq('school_id', row.school_id);
        if (matches) {
          await admin.rpc('apply_payment_to_invoice', {
            p_school_id: row.school_id,
            p_payment_id: row.id,
          });
        }
        reconciled += 1;
      } else if (verified.status === 'failed' || verified.status === 'abandoned') {
        await admin
          .from('payments')
          .update({ status: 'failed' })
          .eq('id', row.id)
          .eq('school_id', row.school_id);
        reconciled += 1;
      }
    } catch {
      // Leave pending for next run if Paystack is temporarily unreachable
    }
  }

  return NextResponse.json({ ok: true, data: { reconciled } });
}
