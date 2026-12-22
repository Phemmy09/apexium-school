import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getStaffContext } from '@/lib/auth/session';
import { getLedgerService } from '@/lib/ledger';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { normalizeNigerianPhone } from '@/lib/format';
import { logEvent } from '@/lib/security/logger';

const syncItemSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('cash_payment'),
    client_uuid: z.string().uuid(),
    invoice_id: z.string().min(3),
    amount_kobo: z.number().int().positive(),
    payer_name: z.string().trim().min(2).max(120),
    payer_phone: z.string().trim().transform(normalizeNigerianPhone),
    payment_method: z.enum(['cash', 'bank_transfer', 'pos']).default('cash'),
  }),
  z.object({
    kind: z.literal('expense'),
    client_uuid: z.string().uuid(),
    category: z.enum(['Salaries', 'Utilities', 'Maintenance', 'Supplies', 'Transport', 'Other']),
    vendor_name: z.string().trim().max(140).default(''),
    description: z.string().trim().min(2).max(500),
    amount_kobo: z.number().int().positive(),
    payment_method: z.enum(['cash', 'bank_transfer', 'pos']).default('cash'),
    expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
]);

const batchSyncSchema = z.object({
  entries: z.array(syncItemSchema).min(1).max(50),
});

export async function POST(req: NextRequest) {
  const staff = await getStaffContext();
  if (!staff || (staff.role !== 'owner' && staff.role !== 'bursar')) {
    return NextResponse.json(
      { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Bursar sign-in required.' } },
      { status: 403 }
    );
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
  const rate = await checkRateLimit({ schoolId: staff.schoolId, action: 'bursary_sync', ip, limit: 30 });
  if (!rate.allowed) {
    return NextResponse.json({ ok: false, error: { code: 'RATE_LIMITED', message: 'Too many sync requests.' } }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON.' } }, { status: 400 });
  }

  const parsed = batchSyncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: 'VALIDATION', message: parsed.error.issues[0]?.message || 'Invalid sync payload.' } },
      { status: 400 }
    );
  }

  const ledger = getLedgerService();
  const results: Array<{
    client_uuid: string;
    sync_status: 'synced' | 'conflict' | 'failed';
    receipt_number?: string;
    message?: string;
  }> = [];

  for (const entry of parsed.data.entries) {
    if (entry.kind === 'cash_payment') {
      const res = await ledger.recordOfflineOrCashPayment(staff.schoolId, staff.userId, {
        invoice_id: entry.invoice_id,
        amount_kobo: entry.amount_kobo,
        payer_name: entry.payer_name,
        payer_phone: entry.payer_phone,
        payment_method: entry.payment_method,
        client_uuid: entry.client_uuid,
      });

      if (res.ok) {
        results.push({
          client_uuid: entry.client_uuid,
          sync_status: 'synced',
          receipt_number: res.data.receiptNumber,
        });
      } else {
        results.push({
          client_uuid: entry.client_uuid,
          sync_status: res.error.code === 'CONFLICT_ALREADY_PAID' ? 'conflict' : 'failed',
          message: res.error.message,
        });
      }
    } else {
      const res = await ledger.recordExpense(staff.schoolId, staff.userId, {
        category: entry.category,
        vendor_name: entry.vendor_name,
        description: entry.description,
        amount_kobo: entry.amount_kobo,
        payment_method: entry.payment_method,
        expense_date: entry.expense_date,
        client_uuid: entry.client_uuid,
      });

      results.push({
        client_uuid: entry.client_uuid,
        sync_status: res.ok ? 'synced' : 'failed',
        ...(res.ok ? {} : { message: res.error.message }),
      });
    }
  }

  logEvent('info', 'bursary_offline_sync', {
    schoolId: staff.schoolId,
    route: '/api/bursary/sync',
  });

  return NextResponse.json({ ok: true, data: { results } });
}
