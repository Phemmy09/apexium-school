import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getStaffContext } from '@/lib/auth/session';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getServerEnv } from '@/lib/env';
import { getPlatformSiteUrl } from '@/lib/notifications/outbox';
import {
  getTierQuote,
  recommendTierForUsage,
  SUBSCRIPTION_TIERS,
  type BillingCycle,
  type PaidTierId,
} from '@/lib/billing/pricing';

const subscribeSchema = z.object({
  tier_id: z.enum(['starter', 'growth', 'prestige']).default('starter'),
  billing_cycle: z.enum(['monthly', 'annual']).default('monthly'),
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
      { ok: false, error: { code: 'VALIDATION', message: 'Choose a valid subscription tier and billing cycle.' } },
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
      .select('contact_email, leadership_email, campus_count, portal_toggles')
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

  const studentCount = studentsCountRes.count ?? 0;
  const teacherCount = teachersCountRes.count ?? 0;
  const campusCount = Number(settingsRes.data.campus_count ?? 1);
  const tierId: PaidTierId = parsed.data.tier_id;
  const cycle: BillingCycle = parsed.data.billing_cycle;
  const chosenTier = SUBSCRIPTION_TIERS[tierId];
  const recommended = recommendTierForUsage({ studentCount, teacherCount, campusCount });

  if (
    (chosenTier.maxStudents !== null && studentCount > chosenTier.maxStudents) ||
    (chosenTier.maxTeachers !== null && teacherCount > chosenTier.maxTeachers) ||
    (chosenTier.maxCampuses !== null && campusCount > chosenTier.maxCampuses)
  ) {
    const recSpec = SUBSCRIPTION_TIERS[recommended];
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'TIER_LIMIT_EXCEEDED',
          message: `Your school currently has ${studentCount} students, ${teacherCount} staff, and ${campusCount} campus(es), which exceeds the ${chosenTier.name} plan limits. Please select ${recSpec.name} or Custom Build.`,
        },
      },
      { status: 400 }
    );
  }

  const quote = getTierQuote(tierId, cycle);
  const existingToggles = (settingsRes.data.portal_toggles ?? {}) as Record<string, unknown>;

  await admin
    .from('school_settings')
    .update({
      ai_credit_pack: chosenTier.aiPackCompat,
      portal_toggles: {
        ...existingToggles,
        billing_plan: { tierId, cycle },
      },
    })
    .eq('school_id', staff.schoolId);

  const payerEmail = String(
    settingsRes.data.leadership_email || settingsRes.data.contact_email || 'owner@school.ng'
  ).toLowerCase();

  const reference = `APXSUB-${tierId.toUpperCase()}-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const siteUrl = getPlatformSiteUrl();

  // No school subaccount — 100% settles directly to the Apexium platform owner's Paystack account.
  const payRes = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: payerEmail,
      amount: quote.amountKobo,
      reference,
      currency: 'NGN',
      callback_url: `${siteUrl}/admin?billing=success&ref=${encodeURIComponent(reference)}`,
      metadata: {
        billing_type: 'platform_subscription',
        school_id: staff.schoolId,
        school_name: schoolRes.data.name,
        tier_id: tierId,
        billing_cycle: cycle,
        duration_days: quote.durationDays,
        ai_credit_pack: chosenTier.aiPackCompat,
        ai_credits_grant: quote.aiCredits,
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
    amount_kobo: quote.amountKobo,
    student_count: studentCount,
    teacher_count: teacherCount,
    campus_count: campusCount,
    ai_credit_pack: chosenTier.aiPackCompat,
    status: 'pending',
  });

  return NextResponse.json({
    ok: true,
    data: {
      authorization_url: payJson.data.authorization_url,
      reference,
      quote: {
        tierId: quote.tierId,
        cycle: quote.cycle,
        amountNaira: quote.amountNaira,
        amountKobo: quote.amountKobo,
        aiCredits: quote.aiCredits,
      },
    },
  });
}
