import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getStaffContext } from '@/lib/auth/session';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getServerEnv } from '@/lib/env';
import { getPlatformSiteUrl } from '@/lib/notifications/outbox';
import { calculateMonthlySubscription, type AiCreditPackId } from '@/lib/billing/pricing';

const subscribeSchema = z.object({
  campus_count: z.number().int().min(1).max(50).optional(),
  ai_credit_pack: z.enum(['standard', 'growth', 'enterprise']).optional(),
});

export async function POST(req: NextRequest) {
  const staff = await getStaffContext();
  if (!staff || staff.role !== 'owner') {
    return NextResponse.json(
      { ok: false, error: { code: 'FORBIDDEN', message: 'School Owner access required to manage billing.' } },
      { status: 403 }
    );
  }

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const parsed = subscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: 'VALIDATION', message: 'Invalid billing preferences.' } },
      { status: 400 }
    );
  }

  const env = getServerEnv();
  if (!env.PAYSTACK_SECRET_KEY) {
    return NextResponse.json(
      { ok: false, error: { code: 'NO_PAYSTACK', message: 'Platform Paystack key is not configured.' } },
      { status: 500 }
    );
  }

  const admin = createSupabaseAdminClient();
  const [schoolRes, settingsRes, studentsCountRes, teachersCountRes] = await Promise.all([
    admin.from('schools').select('id, name, slug').eq('id', staff.schoolId).single(),
    admin
      .from('school_settings')
      .select('contact_email, leadership_email, campus_count, ai_credit_pack')
      .eq('school_id', staff.schoolId)
      .single(),
    admin
      .from('students')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', staff.schoolId)
      .is('deleted_at', null),
    admin
      .from('staff_profiles')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', staff.schoolId)
      .eq('is_active', true)
      .is('deleted_at', null),
  ]);

  if (!schoolRes.data || !settingsRes.data) {
    return NextResponse.json(
      { ok: false, error: { code: 'NOT_FOUND', message: 'School record not found.' } },
      { status: 404 }
    );
  }

  const campusCount = parsed.data.campus_count ?? Number(settingsRes.data.campus_count ?? 1);
  const aiCreditPack = (parsed.data.ai_credit_pack ??
    settingsRes.data.ai_credit_pack ??
    'standard') as AiCreditPackId;

  await admin
    .from('school_settings')
    .update({ campus_count: campusCount, ai_credit_pack: aiCreditPack })
    .eq('school_id', staff.schoolId);

  const quote = calculateMonthlySubscription({
    studentCount: studentsCountRes.count ?? 0,
    teacherCount: teachersCountRes.count ?? 0,
    campusCount,
    aiCreditPack,
  });

  const payerEmail = String(
    settingsRes.data.leadership_email || settingsRes.data.contact_email || 'owner@school.ng'
  ).toLowerCase();

  const reference = `APXSUB-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const siteUrl = getPlatformSiteUrl();

  // NOTE: Intentionally NO subaccount code here — 100% of SaaS subscription revenue
  // settles directly into the Apexium platform owner's Paystack account.
  const payRes = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: payerEmail,
      amount: quote.totalKobo,
      reference,
      currency: 'NGN',
      callback_url: `${siteUrl}/admin?billing=success&ref=${encodeURIComponent(reference)}`,
      metadata: {
        billing_type: 'platform_subscription',
        school_id: staff.schoolId,
        school_name: schoolRes.data.name,
        campus_count: quote.campusCount,
        ai_credit_pack: quote.aiCreditPack,
        ai_credits_grant: quote.aiCreditsIncluded,
      },
    }),
  });

  const payJson = (await payRes.json()) as {
    status: boolean;
    message?: string;
    data?: { authorization_url?: string };
  };

  if (!payRes.ok || !payJson.status || !payJson.data?.authorization_url) {
    return NextResponse.json(
      { ok: false, error: { code: 'PAYSTACK_ERR', message: payJson.message || 'Could not initialize subscription payment.' } },
      { status: 502 }
    );
  }

  await admin.from('platform_subscriptions').insert({
    school_id: staff.schoolId,
    reference,
    amount_kobo: quote.totalKobo,
    student_count: quote.studentCount,
    teacher_count: quote.teacherCount,
    campus_count: quote.campusCount,
    ai_credit_pack: quote.aiCreditPack,
    status: 'pending',
  });

  return NextResponse.json({
    ok: true,
    data: {
      authorization_url: payJson.data.authorization_url,
      reference,
      quote,
    },
  });
}
