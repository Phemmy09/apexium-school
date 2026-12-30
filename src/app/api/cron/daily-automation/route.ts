import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getTierQuote, resolveEffectiveTier } from '@/lib/billing/pricing';
import {
  enqueueNotification,
  getPlatformInfoEmail,
  processOutboxBatch,
} from '@/lib/notifications/outbox';
import { formatNaira } from '@/lib/format';
import { getMonthDayInTimezone, isBirthdayOnDate } from '@/lib/birthdays';

const TRIAL_REMINDER_MILESTONES = new Set([30, 15, 10, 7, 3, 2, 1]);
const RENEWAL_REMINDER_MILESTONES = new Set([7, 3, 1]);
const FEE_DUE_MILESTONES = new Set([7, 3, 1, 0, -7]);

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const env = getServerEnv();
  const authHeader = req.headers.get('authorization');
  if (!env.CRON_SECRET || authHeader !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json(
      { ok: false, error: { code: 'UNAUTHORIZED', message: 'Forbidden.' } },
      { status: 401 }
    );
  }

  const admin = createSupabaseAdminClient();
  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const todayIso = nowIso.slice(0, 10);
  const tomorrowIso = new Date(nowMs + 86_400_000).toISOString().slice(0, 10);
  const todayStartIso = `${todayIso}T00:00:00.000Z`;
  const dayMs = 86_400_000;

  let trialReminders = 0;
  let trialExpiredNotices = 0;
  let renewalReminders = 0;
  let autoRenewalsTriggered = 0;
  let tourReminders = 0;
  let feeReminders = 0;
  let birthdayGreetings = 0;
  let birthdayDigests = 0;

  async function getSchoolTierQuote(schoolId: string) {
    const [{ data: settings }, studentsRes, teachersRes] = await Promise.all([
      admin
        .from('school_settings')
        .select('leadership_email, contact_email, campus_count, portal_toggles')
        .eq('school_id', schoolId)
        .maybeSingle(),
      admin
        .from('students')
        .select('id', { count: 'exact', head: true })
        .eq('school_id', schoolId)
        .is('deleted_at', null),
      admin
        .from('staff_profiles')
        .select('id', { count: 'exact', head: true })
        .eq('school_id', schoolId)
        .eq('is_active', true)
        .is('deleted_at', null),
    ]);

    const studentCount = studentsRes.count ?? 0;
    const teacherCount = teachersRes.count ?? 0;
    const campusCount = Number(settings?.campus_count ?? 1);
    const email = String(settings?.leadership_email || settings?.contact_email || '').toLowerCase();

    const { tierId, cycle } = resolveEffectiveTier({
      portalToggles: settings?.portal_toggles,
      studentCount,
      teacherCount,
      campusCount,
    });
    const quote = getTierQuote(tierId, cycle);
    return { email, studentCount, teacherCount, campusCount, quote };
  }

  // JOB 1: 90-Day Trial Countdown Reminders (30, 15, 10, 7, 3, 2, 1 days left) & Expiry Notice
  const { data: trialSchools } = await admin
    .from('schools')
    .select('id, name, trial_ends_at')
    .eq('status', 'trial')
    .not('trial_ends_at', 'is', null)
    .limit(100);

  for (const sch of trialSchools ?? []) {
    const daysLeft = Math.ceil((Date.parse(String(sch.trial_ends_at)) - nowMs) / dayMs);
    const { email, quote } = await getSchoolTierQuote(String(sch.id));

    if (TRIAL_REMINDER_MILESTONES.has(daysLeft) && email) {
      await enqueueNotification({
        schoolId: String(sch.id),
        channel: 'email',
        recipient: email,
        template: 'trial_ending_reminder',
        payload: {
          school_name: String(sch.name),
          days_left: daysLeft,
          amount_formatted: `${formatNaira(quote.amountKobo)} (${quote.tier.name} - ${quote.cycle})`,
        },
        idempotencyKey: `trial_reminder:${sch.id}:d${daysLeft}`,
        sendNow: true,
      });
      trialReminders += 1;
    } else if (daysLeft <= 0 && daysLeft >= -3) {
      if (email) {
        await enqueueNotification({
          schoolId: String(sch.id),
          channel: 'email',
          recipient: email,
          template: 'trial_expired_notice',
          payload: {
            school_name: String(sch.name),
            amount_formatted: `${formatNaira(quote.amountKobo)} (${quote.tier.name})`,
          },
          idempotencyKey: `trial_expired:${sch.id}:${todayIso}`,
          sendNow: true,
        });
        trialExpiredNotices += 1;
      }

      await enqueueNotification({
        schoolId: String(sch.id),
        channel: 'email',
        recipient: getPlatformInfoEmail(),
        template: 'trial_expired_notice',
        payload: {
          school_name: String(sch.name),
          amount_formatted: `${formatNaira(quote.amountKobo)} (${quote.tier.name})`,
        },
        idempotencyKey: `trial_expired_alert:${sch.id}`,
        sendNow: true,
      });
    }
  }

  // JOB 2: Active Paid Subscription Reminders (7, 3, 1 days before) & Paystack Auto-Renewal
  const { data: activeSchools } = await admin
    .from('schools')
    .select('id, name, renews_on')
    .eq('status', 'active')
    .not('renews_on', 'is', null)
    .limit(100);

  for (const sch of activeSchools ?? []) {
    const renewMs = Date.parse(String(sch.renews_on));
    const daysUntilRenewal = Math.ceil((renewMs - nowMs) / dayMs);
    const renewDateIso = String(sch.renews_on).slice(0, 10);

    if (RENEWAL_REMINDER_MILESTONES.has(daysUntilRenewal)) {
      const { email, quote } = await getSchoolTierQuote(String(sch.id));
      if (email) {
        await enqueueNotification({
          schoolId: String(sch.id),
          channel: 'email',
          recipient: email,
          template: 'renewal_upcoming_reminder',
          payload: {
            school_name: String(sch.name),
            days_left: daysUntilRenewal,
            renewal_date: renewDateIso,
            amount_formatted: `${formatNaira(quote.amountKobo)} (${quote.tier.name} - ${quote.cycle})`,
          },
          idempotencyKey: `renewal_upcoming:${sch.id}:${renewDateIso}:d${daysUntilRenewal}`,
          sendNow: true,
        });
        renewalReminders += 1;
      }
    } else if (renewMs <= nowMs && env.PAYSTACK_SECRET_KEY) {
      const { data: existingToday } = await admin
        .from('platform_subscriptions')
        .select('id')
        .eq('school_id', sch.id)
        .like('reference', 'APXAUTO-%')
        .gte('created_at', todayStartIso)
        .limit(1)
        .maybeSingle();

      if (existingToday) continue;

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

      const { email, studentCount, teacherCount, campusCount, quote } = await getSchoolTierQuote(
        String(sch.id)
      );
      if (!email) continue;

      const reference = `APXAUTO-${quote.tierId.toUpperCase()}-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      await admin.from('platform_subscriptions').insert({
        school_id: sch.id,
        reference,
        amount_kobo: quote.amountKobo,
        student_count: studentCount,
        teacher_count: teacherCount,
        campus_count: campusCount,
        ai_credit_pack: quote.tier.aiPackCompat,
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
          amount: quote.amountKobo,
          reference,
          metadata: {
            billing_type: 'platform_subscription',
            school_id: sch.id,
            tier_id: quote.tierId,
            billing_cycle: quote.cycle,
            duration_days: quote.durationDays,
            ai_credit_pack: quote.tier.aiPackCompat,
            ai_credits_grant: quote.aiCredits,
          },
        }),
      });
      if (chargeRes.ok) autoRenewalsTriggered += 1;
    }
  }

  // JOB 3: Scheduled Campus Tour Reminders (Today & Tomorrow)
  const { data: tours } = await admin
    .from('campus_tours')
    .select('id, school_id, parent_name, parent_email, preferred_date, preferred_time, section_interest, schools(name, slug)')
    .eq('status', 'scheduled')
    .in('preferred_date', [todayIso, tomorrowIso])
    .limit(100);

  for (const tour of tours ?? []) {
    const email = String(tour.parent_email ?? '').trim().toLowerCase();
    if (!email) continue;
    const sch = tour.schools as unknown as { name?: string; slug?: string } | null;

    await enqueueNotification({
      schoolId: String(tour.school_id),
      channel: 'email',
      recipient: email,
      template: 'campus_tour_reminder',
      payload: {
        school_name: sch?.name ?? 'School',
        school_slug: sch?.slug ?? '',
        parent_name: String(tour.parent_name ?? 'Parent/Guardian'),
        preferred_date: String(tour.preferred_date),
        preferred_time: String(tour.preferred_time ?? '10:00 AM'),
        section_interest: String(tour.section_interest ?? ''),
      },
      idempotencyKey: `tour_reminder:${tour.id}:${String(tour.preferred_date)}`,
      sendNow: true,
    });
    tourReminders += 1;
  }

  // JOB 4: Parent School Fee Reminders (7, 3, 1, 0 days before due & 7 days overdue)
  const { data: invoices } = await admin
    .from('invoices')
    .select('id, school_id, student_id, invoice_number, balance_kobo, due_date, schools(name, slug), students(first_name, last_name, guardian_email)')
    .in('status', ['issued', 'partially_paid'])
    .gt('balance_kobo', 0)
    .not('due_date', 'is', null)
    .limit(200);

  for (const inv of invoices ?? []) {
    const dueMs = Date.parse(`${String(inv.due_date)}T00:00:00.000Z`);
    const todayMidnightMs = Date.parse(todayStartIso);
    const daysToDue = Math.round((dueMs - todayMidnightMs) / dayMs);
    if (!FEE_DUE_MILESTONES.has(daysToDue)) continue;

    const stu = inv.students as unknown as {
      first_name?: string;
      last_name?: string;
      guardian_email?: string;
    } | null;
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
      idempotencyKey: `fee_reminder:${inv.id}:d${daysToDue}`,
      sendNow: true,
    });
    feeReminders += 1;
  }

  // JOB 5: Multi-Tenant Daily Birthday Celebrations (Students, Staff, Leadership & Parents/Guardians)
  const { data: allActiveSchools } = await admin
    .from('schools')
    .select('id, name, slug, timezone')
    .in('status', ['active', 'trial'])
    .limit(200);

  for (const sch of allActiveSchools ?? []) {
    const schoolId = String(sch.id);
    const schoolName = String(sch.name ?? 'School');
    const schoolSlug = String(sch.slug ?? '');
    const tzNow = getMonthDayInTimezone(now, sch.timezone as string | null);

    const [schSettingsRes, stuRes, stfRes, ldrRes, leadRes] = await Promise.all([
      admin
        .from('school_settings')
        .select('leadership_email, contact_email')
        .eq('school_id', schoolId)
        .maybeSingle(),
      admin
        .from('students')
        .select(
          'id, first_name, last_name, class_name, date_of_birth, student_email, guardian_name, guardian_email, guardian_date_of_birth'
        )
        .eq('school_id', schoolId)
        .is('deleted_at', null)
        .limit(1000),
      admin
        .from('staff_profiles')
        .select('id, full_name, role_title, date_of_birth, permissions')
        .eq('school_id', schoolId)
        .eq('is_active', true)
        .is('deleted_at', null)
        .limit(300),
      admin
        .from('leadership_profiles')
        .select('id, full_name, title, email, date_of_birth')
        .eq('school_id', schoolId)
        .is('deleted_at', null)
        .limit(50),
      admin
        .from('crm_leads')
        .select('id, full_name, email, segment, date_of_birth, unsubscribed')
        .eq('school_id', schoolId)
        .eq('unsubscribed', false)
        .not('date_of_birth', 'is', null)
        .limit(500),
    ]);

    const sentEmailsToday = new Set<string>();
    const digestLines: string[] = [];

    const sendWish = async (opts: {
      key: string;
      email: string;
      name: string;
      roleLabel: string;
    }) => {
      const cleanEmail = opts.email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@') || sentEmailsToday.has(`${opts.name}:${cleanEmail}`)) {
        return;
      }
      sentEmailsToday.add(`${opts.name}:${cleanEmail}`);
      await enqueueNotification({
        schoolId,
        channel: 'email',
        recipient: cleanEmail,
        template: 'birthday_greeting',
        payload: {
          school_name: schoolName,
          school_slug: schoolSlug,
          celebrant_name: opts.name,
          role_label: opts.roleLabel,
        },
        idempotencyKey: `birthday:${schoolId}:${opts.key}:${tzNow.year}`,
        sendNow: true,
      });
      birthdayGreetings += 1;
    };

    for (const s of stuRes.data ?? []) {
      const studentName = `${String(s.first_name ?? '')} ${String(s.last_name ?? '')}`.trim();
      if (isBirthdayOnDate(s.date_of_birth as string | null, tzNow.year, tzNow.month, tzNow.day)) {
        digestLines.push(`• ${studentName} (Student — ${String(s.class_name ?? '')})`);
        if (s.student_email) {
          await sendWish({
            key: `stu:${s.id}:self`,
            email: String(s.student_email),
            name: studentName,
            roleLabel: 'Student',
          });
        }
        if (s.guardian_email) {
          await sendWish({
            key: `stu:${s.id}:guardian`,
            email: String(s.guardian_email),
            name: studentName,
            roleLabel: 'Student',
          });
        }
      }

      if (
        s.guardian_name &&
        isBirthdayOnDate(s.guardian_date_of_birth as string | null, tzNow.year, tzNow.month, tzNow.day)
      ) {
        digestLines.push(`• ${String(s.guardian_name)} (Parent / Guardian)`);
        if (s.guardian_email) {
          await sendWish({
            key: `grd:${s.id}`,
            email: String(s.guardian_email),
            name: String(s.guardian_name),
            roleLabel: 'Parent / Guardian',
          });
        }
      }
    }

    for (const st of stfRes.data ?? []) {
      if (!isBirthdayOnDate(st.date_of_birth as string | null, tzNow.year, tzNow.month, tzNow.day)) {
        continue;
      }
      const staffName = String(st.full_name ?? '').trim();
      const roleTitle = String(st.role_title ?? 'Staff Member');
      digestLines.push(`• ${staffName} (Staff — ${roleTitle})`);
      const perms = (st.permissions ?? {}) as Record<string, unknown>;
      const staffEmail = typeof perms.email === 'string' ? perms.email : '';
      if (staffEmail) {
        await sendWish({
          key: `stf:${st.id}`,
          email: staffEmail,
          name: staffName,
          roleLabel: roleTitle,
        });
      }
    }

    for (const ldr of ldrRes.data ?? []) {
      if (!isBirthdayOnDate(ldr.date_of_birth as string | null, tzNow.year, tzNow.month, tzNow.day)) {
        continue;
      }
      const ldrName = String(ldr.full_name ?? '').trim();
      const ldrTitle = String(ldr.title ?? 'School Leadership');
      digestLines.push(`• ${ldrName} (Leadership — ${ldrTitle})`);
      if (ldr.email) {
        await sendWish({
          key: `ldr:${ldr.id}`,
          email: String(ldr.email),
          name: ldrName,
          roleLabel: ldrTitle,
        });
      }
    }

    for (const lead of leadRes.data ?? []) {
      if (!isBirthdayOnDate(lead.date_of_birth as string | null, tzNow.year, tzNow.month, tzNow.day)) {
        continue;
      }
      const leadEmail = String(lead.email ?? '').trim().toLowerCase();
      const leadName = String(lead.full_name ?? '').trim();
      if (!leadName || !leadEmail) continue;
      if (Array.from(sentEmailsToday).some((k) => k.endsWith(`:${leadEmail}`))) continue;
      digestLines.push(`• ${leadName} (Community Member)`);
      await sendWish({
        key: `lead:${lead.id}`,
        email: leadEmail,
        name: leadName,
        roleLabel: 'School Community Member',
      });
    }

    const adminEmail = String(
      schSettingsRes.data?.leadership_email || schSettingsRes.data?.contact_email || ''
    ).trim().toLowerCase();
    if (digestLines.length > 0 && adminEmail) {
      await enqueueNotification({
        schoolId,
        channel: 'email',
        recipient: adminEmail,
        template: 'school_birthday_digest',
        payload: {
          school_name: schoolName,
          count: digestLines.length,
          celebrants_list: digestLines.join('\n'),
        },
        idempotencyKey: `birthday_digest:${schoolId}:${tzNow.dateIso}`,
        sendNow: true,
      });
      birthdayDigests += 1;
    }
  }

  // JOB 6: Retry any failed/pending outbox emails or SMS
  const outboxProcessed = await processOutboxBatch(25);

  return NextResponse.json({
    ok: true,
    data: {
      ranAt: nowIso,
      trialReminders,
      trialExpiredNotices,
      renewalReminders,
      autoRenewalsTriggered,
      tourReminders,
      feeReminders,
      birthdayGreetings,
      birthdayDigests,
      outboxProcessed,
    },
  });
}
