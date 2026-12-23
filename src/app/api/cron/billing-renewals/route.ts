import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { calculateMonthlySubscription, type AiCreditPackId } from '@/lib/billing/pricing';
import { enqueueNotification } from '@/lib/notifications/outbox';
import { formatNaira } from '@/lib/format';

export async function GET(req: NextRequest) {
  const env = getServerEnv();
  const authHeader = req.headers.get('authorization');
  if (!env.CRON_SECRET || authHeader !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Forbidden.' } }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const nowIso = new Date().toISOString();
  const in7DaysIso = new Date(Date.now() + 7 * 86_400_000).toISOString();

  let renewed = 0;
  let reminders = 0;

  // 1. Send trial-ending reminders to schools whose 90-day trial ends within 7 days
  const { data: trialSchools } = await admin
    .from('schools')
    .select('id, name, trial_ends_at')
    .eq('status', 'trial')
    .gte('trial_ends_at', nowIso)
    .lte('trial_ends_at', in7DaysIso)
    .limit(50);

  for (const sch of trialSchools ?? []) {
    const [{ data: settings }, studentsRes, teachersRes] = await Promise.all([
      admin
        .from('school_settings')
        .select('leadership_email, contact_email, campus_count, ai_credit_pack')
        .eq('school_id', sch.id)
        .maybeSingle(),
      admin.from('students').select('id', { count: 'exact', head: true }).eq('school_id', sch.id).is('deleted_at', null),
      admin.from('staff_profiles').select('id', { count: 'exact', head: true }).eq('school_id', sch.id).eq('is_active', true).is('deleted_at', null),
    ]);

    const email = String(settings?.leadership_email || settings?.contact_email || '').toLowerCase();
    if (!email) continue;

    const quote = calculateMonthlySubscription({
      studentCount: studentsRes.count ?? 0,
      teacherCount: teachersRes.count ?? 0,
      campusCount: Number(settings?.campus_count ?? 1),
      aiCreditPack: (settings?.ai_credit_pack ?? 'standard') as AiCreditPackId,
    });
    const daysLeft = Math.max(
      1,
      Math.ceil((Date.parse(String(sch.trial_ends_at)) - Date.now()) / 86_400_000)
    );

    await enqueueNotification({
      schoolId: String(sch.id),
      channel: 'email',
      recipient: email,
      template: 'trial_ending_reminder',
      payload: {
        school_name: String(sch.name),
        days_left: daysLeft,
        amount_formatted: formatNaira(quote.totalKobo),
      },
      idempotencyKey: `trial_reminder:${sch.id}:${new Date().toISOString().slice(0, 10)}`,
      sendNow: true,
    });
    reminders += 1;
  }

  // 2. Auto-charge active schools due for renewal using saved Paystack authorization code
  if (env.PAYSTACK_SECRET_KEY) {
    const { data: dueSchools } = await admin
      .from('schools')
      .select('id, name')
      .eq('status', 'active')
      .lte('renews_on', nowIso)
      .limit(50);

    for (const sch of dueSchools ?? []) {
      const { data: lastPaid } = await admin
        .from('platform_subscriptions')
        .select('paystack_authorization_code')
        .eq('school_id', sch.id)
        .eq('status', 'paid')
        .neq('paystack_authorization_code', '')
        .order('paid_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!lastPaid?.paystack_authorization_code) continue;

      const [{ data: settings }, studentsRes, teachersRes] = await Promise.all([
        admin
          .from('school_settings')
          .select('leadership_email, contact_email, campus_count, ai_credit_pack')
          .eq('school_id', sch.id)
          .maybeSingle(),
        admin.from('students').select('id', { count: 'exact', head: true }).eq('school_id', sch.id).is('deleted_at', null),
        admin.from('staff_profiles').select('id', { count: 'exact', head: true }).eq('school_id', sch.id).eq('is_active', true).is('deleted_at', null),
      ]);

      const email = String(settings?.leadership_email || settings?.contact_email || '').toLowerCase();
      if (!email) continue;

      const quote = calculateMonthlySubscription({
        studentCount: studentsRes.count ?? 0,
        teacherCount: teachersRes.count ?? 0,
        campusCount: Number(settings?.campus_count ?? 1),
        aiCreditPack: (settings?.ai_credit_pack ?? 'standard') as AiCreditPackId,
      });
      const reference = `APXAUTO-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      await admin.from('platform_subscriptions').insert({
        school_id: sch.id,
        reference,
        amount_kobo: quote.totalKobo,
        student_count: quote.studentCount,
        teacher_count: quote.teacherCount,
        campus_count: quote.campusCount,
        ai_credit_pack: quote.aiCreditPack,
        status: 'pending',
      });

      const chargeRes = await fetch('https://api.paystack.co/transaction/charge_authorization', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          authorization_code: lastPaid.paystack_authorization_code,
          email,
          amount: quote.totalKobo,
          reference,
          metadata: {
            billing_type: 'platform_subscription',
            school_id: sch.id,
            ai_credit_pack: quote.aiCreditPack,
            ai_credits_grant: quote.aiCreditsIncluded,
          },
        }),
      });
      if (chargeRes.ok) renewed += 1;
    }
  }

  return NextResponse.json({ ok: true, data: { renewed, reminders } });
}
