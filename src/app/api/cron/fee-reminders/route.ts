import { NextResponse, type NextRequest } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { enqueueNotification } from '@/lib/notifications/outbox';
import { formatNaira } from '@/lib/format';

export async function GET(req: NextRequest) {
  const env = getServerEnv();
  const authHeader = req.headers.get('authorization');
  if (!env.CRON_SECRET || authHeader !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Forbidden.' } }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const { data: invoices } = await admin
    .from('invoices')
    .select('id, school_id, student_id, invoice_number, balance_kobo, due_date, schools(name, slug), students(first_name, last_name, guardian_email)')
    .in('status', ['issued', 'partially_paid'])
    .gt('balance_kobo', 0)
    .limit(100);

  let sent = 0;
  const dateStamp = new Date().toISOString().slice(0, 10);

  for (const inv of invoices ?? []) {
    const stu = inv.students as unknown as { first_name?: string; last_name?: string; guardian_email?: string } | null;
    const sch = inv.schools as unknown as { name?: string; slug?: string } | null;
    const email = (stu?.guardian_email ?? '').trim().toLowerCase();
    if (!email) continue;

    const { data: dva } = await admin
      .from('student_virtual_accounts')
      .select('bank_name, account_number, account_name')
      .eq('school_id', inv.school_id)
      .eq('student_id', inv.student_id)
      .maybeSingle();

    await enqueueNotification({
      schoolId: String(inv.school_id),
      channel: 'email',
      recipient: email,
      template: 'fee_reminder',
      payload: {
        school_name: sch?.name ?? 'School',
        school_slug: sch?.slug ?? '',
        student_name: `${stu?.first_name ?? ''} ${stu?.last_name ?? ''}`.trim() || 'Student',
        invoice_number: String(inv.invoice_number ?? ''),
        balance_formatted: formatNaira(Number(inv.balance_kobo ?? 0)),
        due_date: String(inv.due_date ?? ''),
        dva_bank: dva?.bank_name ?? '',
        dva_account: dva?.account_number ?? '',
        dva_name: dva?.account_name ?? '',
      },
      idempotencyKey: `fee_reminder:${inv.id}:${dateStamp}`,
      sendNow: true,
    });
    sent += 1;
  }

  return NextResponse.json({ ok: true, data: { sent } });
}
