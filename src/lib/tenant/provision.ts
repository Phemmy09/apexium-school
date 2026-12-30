import 'server-only';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { RESERVED_SLUGS } from '@/lib/tenant/slugs';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { normalizeNigerianPhone } from '@/lib/format';
import { writeAuditLog } from '@/lib/security/audit';
import {
  enqueueNotification,
  getPlatformInfoEmail,
  getPlatformSiteUrl,
  getSuperAdminAlertEmail,
  sendBrandedEmail,
} from '@/lib/notifications/outbox';
import { upsertCrmLead } from '@/lib/crm/leads';
import {
  SUBSCRIPTION_TIERS,
  type BillingCycle,
  type PaidTierId,
} from '@/lib/billing/pricing';
import {
  formatRegionalTierPrice,
  getRegionProfileByCountry,
  isValidTimezone,
} from '@/lib/geo/region';
import { normalizeIsoDateOrNull } from '@/lib/students/standards';
import type { CurrencyCode } from '@/lib/format';

export type SchoolPreset = 'unified' | 'primary' | 'secondary';

export interface ProvisionSchoolInput {
  name: string;
  secondary_name?: string;
  slug: string;
  motto?: string;
  campus_address: string;
  contact_email: string;
  leadership_email?: string;
  phone_primary: string;
  whatsapp_number?: string;
  preset: SchoolPreset;
  tier_id?: PaidTierId;
  billing_cycle?: BillingCycle;
  country_code?: string;
  currency_code?: CurrencyCode;
  timezone?: string;
  owner_name?: string;
  owner_date_of_birth?: string;
  owner_password?: string;
  actorUserId?: string;
  source?: 'super_admin_wizard' | 'public_self_onboard';
}

export interface ProvisionSchoolResult {
  ok: true;
  schoolId: string;
  slug: string;
  name: string;
  ownerStatus: string;
  websiteUrl: string;
  portalUrl: string;
  adminUrl: string;
  tierId: PaidTierId;
  tierName: string;
  billingCycle: BillingCycle;
  aiCreditsGranted: number;
  currencyCode: CurrencyCode;
  postTrialPriceLabel: string;
}

export interface ProvisionSchoolError {
  ok: false;
  status: number;
  code: string;
  message: string;
}

const PRESET_CONFIG: Record<
  SchoolPreset,
  {
    programs: Array<{
      slug: string;
      title: string;
      range: string;
      summary: string;
      highlights: string[];
      levels: string[];
    }>;
    fees: Array<{
      section: string;
      class_group: string;
      title: string;
      amount_kobo: number;
      levy_kobo: number;
    }>;
  }
> = {
  unified: {
    programs: [
      {
        slug: 'montessori',
        title: 'Early Years / Montessori',
        range: 'Creche, Reception 1–2 & Nursery 1–2',
        summary:
          'Safe, engaging early childhood education building phonics, numeracy, and independence.',
        highlights: [
          'Phonics & Early Reading',
          'Practical Life & Sensory Learning',
          'Numeracy Foundations',
        ],
        levels: ['Creche', 'Reception 1', 'Reception 2', 'Nursery 1', 'Nursery 2'],
      },
      {
        slug: 'primary',
        title: 'Primary School (Basic 1–6)',
        range: 'Basic 1 – Basic 6',
        summary:
          'Strong literacy, numeracy, science, and digital readiness preparing pupils for college.',
        highlights: [
          'English & Mathematics Mastery',
          'Basic Science & ICT',
          'Common Entrance Prep',
        ],
        levels: ['Basic 1', 'Basic 2', 'Basic 3', 'Basic 4', 'Basic 5', 'Basic 6'],
      },
      {
        slug: 'college',
        title: 'Secondary College',
        range: 'JSS1 – S.S III',
        summary:
          'Structured secondary education preparing students for BECE, WAEC, NECO, and UTME.',
        highlights: ['STEM & Humanities Tracks', 'CBT Exam Prep', 'Career & Moral Mentorship'],
        levels: ['JSS1', 'JSS2', 'JSS3', 'S.S I', 'S.S II', 'S.S III'],
      },
    ],
    fees: [
      {
        section: 'Early Years / Montessori',
        class_group: 'Creche & Reception',
        title: 'Termly Tuition',
        amount_kobo: 5000000,
        levy_kobo: 500000,
      },
      {
        section: 'Primary School',
        class_group: 'Basic 1 – Basic 6',
        title: 'Termly Tuition',
        amount_kobo: 7500000,
        levy_kobo: 1000000,
      },
      {
        section: 'Secondary College',
        class_group: 'JSS1 – S.S III',
        title: 'Termly Tuition',
        amount_kobo: 9500000,
        levy_kobo: 1500000,
      },
    ],
  },
  primary: {
    programs: [
      {
        slug: 'nursery',
        title: 'Early Years / Nursery',
        range: 'Creche – Nursery 2',
        summary: 'Foundational phonics, numeracy, and playful discovery.',
        highlights: ['Phonics & Reading', 'Numeracy Basics', 'Character Building'],
        levels: ['Creche', 'Reception 1', 'Nursery 1', 'Nursery 2'],
      },
      {
        slug: 'primary',
        title: 'Primary School (Basic 1–6)',
        range: 'Basic 1 – Basic 6',
        summary: 'Core primary curriculum with STEM, ICT, and Common Entrance preparation.',
        highlights: ['English & Mathematics', 'Basic Science & ICT', 'Common Entrance Prep'],
        levels: ['Basic 1', 'Basic 2', 'Basic 3', 'Basic 4', 'Basic 5', 'Basic 6'],
      },
    ],
    fees: [
      {
        section: 'Early Years / Nursery',
        class_group: 'Creche – Nursery 2',
        title: 'Termly Tuition',
        amount_kobo: 5000000,
        levy_kobo: 500000,
      },
      {
        section: 'Primary School',
        class_group: 'Basic 1 – Basic 6',
        title: 'Termly Tuition',
        amount_kobo: 7000000,
        levy_kobo: 1000000,
      },
    ],
  },
  secondary: {
    programs: [
      {
        slug: 'junior-secondary',
        title: 'Junior Secondary (JSS1–JSS3)',
        range: 'JSS1 – JSS3',
        summary: 'Broad junior secondary curriculum preparing students for BECE.',
        highlights: ['Core Sciences & Languages', 'Basic Technology & ICT', 'BECE Preparation'],
        levels: ['JSS1', 'JSS2', 'JSS3'],
      },
      {
        slug: 'senior-secondary',
        title: 'Senior Secondary (SS1–SS3)',
        range: 'S.S I – S.S III',
        summary:
          'Science, Commercial, and Arts pathways preparing scholars for WAEC, NECO & UTME.',
        highlights: ['Science, Business & Arts Tracks', 'CBT Analytics', 'University Readiness'],
        levels: ['S.S I', 'S.S II', 'S.S III'],
      },
    ],
    fees: [
      {
        section: 'Junior Secondary',
        class_group: 'JSS1 – JSS3',
        title: 'Termly Tuition',
        amount_kobo: 8500000,
        levy_kobo: 1200000,
      },
      {
        section: 'Senior Secondary',
        class_group: 'S.S I – S.S III',
        title: 'Termly Tuition',
        amount_kobo: 9500000,
        levy_kobo: 1500000,
      },
    ],
  },
};

const CORE_SUBJECTS = [
  { name: 'English Language', code: 'ENG', section: 'All' },
  { name: 'Mathematics', code: 'MTH', section: 'All' },
  { name: 'Basic Science & Technology', code: 'BST', section: 'All' },
  { name: 'Civic & Moral Education', code: 'CVE', section: 'All' },
  { name: 'Computer Studies / ICT', code: 'ICT', section: 'All' },
  { name: 'Phonics & Diction', code: 'PHN', section: 'Early Years / Primary' },
  { name: 'Quantitative Reasoning', code: 'QTR', section: 'Primary' },
  { name: 'Literature in English', code: 'LIT', section: 'Secondary' },
];

export async function provisionNewSchool(
  input: ProvisionSchoolInput
): Promise<ProvisionSchoolResult | ProvisionSchoolError> {
  const slug = input.slug.trim().toLowerCase();
  if (RESERVED_SLUGS.has(slug)) {
    return { ok: false, status: 400, code: 'RESERVED_SLUG', message: 'That school slug is reserved.' };
  }

  if (input.owner_password && input.owner_password.length < 8) {
    return {
      ok: false,
      status: 400,
      code: 'WEAK_PASSWORD',
      message: 'Owner password must be at least 8 characters.',
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin.from('schools').select('id').eq('slug', slug).maybeSingle();
  if (existing) {
    return {
      ok: false,
      status: 409,
      code: 'SLUG_EXISTS',
      message: `A school with URL slug "${slug}" already exists. Choose a different slug.`,
    };
  }

  const tierId: PaidTierId = input.tier_id ?? 'starter';
  const billingCycle: BillingCycle = input.billing_cycle ?? 'monthly';
  const tierSpec = SUBSCRIPTION_TIERS[tierId];
  const aiCreditsGranted = tierSpec.aiCredits ?? 500;
  const region = getRegionProfileByCountry(input.country_code, { timezone: input.timezone });
  const currencyCode: CurrencyCode = input.currency_code ?? region.currency;
  const safeTimezone = isValidTimezone(input.timezone)
    ? input.timezone.trim()
    : region.timezone || 'Africa/Lagos';
  const postTrialPriceLabel = `${formatRegionalTierPrice(
    { ...region, currency: currencyCode },
    tierId,
    billingCycle
  )}/${billingCycle === 'annual' ? 'year' : 'month'}`;
  const planSummaryLabel = `${tierSpec.name} (${billingCycle}) — ${postTrialPriceLabel} after 90-day free trial`;

  const cleanName = sanitizePlainText(input.name, 140);
  const trialEndsAt = new Date(Date.now() + 90 * 86_400_000).toISOString();
  const { data: school, error: schoolErr } = await admin
    .from('schools')
    .insert({
      name: cleanName,
      secondary_name: input.secondary_name ? sanitizePlainText(input.secondary_name, 140) : null,
      slug,
      status: input.source === 'public_self_onboard' ? 'trial' : 'active',
      trial_ends_at: trialEndsAt,
      timezone: safeTimezone,
    })
    .select('id, slug, name')
    .single();

  if (schoolErr || !school) {
    return {
      ok: false,
      status: 500,
      code: 'DB_ERROR',
      message: schoolErr?.message || 'Failed creating school.',
    };
  }

  const schoolId = String(school.id);
  const phone = normalizeNigerianPhone(input.phone_primary);
  const whatsapp = input.whatsapp_number ? normalizeNigerianPhone(input.whatsapp_number) : phone;
  const schoolCode = slug.toUpperCase().slice(0, 20);
  const preset = PRESET_CONFIG[input.preset];
  const siteUrl = getPlatformSiteUrl();
  const websiteUrl = `${siteUrl}/s/${school.slug}`;
  const portalUrl = `${siteUrl}/s/${school.slug}/portal`;
  const adminUrl = `${siteUrl}/admin`;

  await admin.from('school_settings').insert({
    school_id: schoolId,
    colors: {
      primary: '#9E2A4B',
      primaryLight: '#C4A56A',
      surfaceDark: '#132238',
      surfaceLight: '#F6F4EF',
      accent: '#132238',
    },
    tagline: `${school.name} — Official Website & Parent Portal`,
    motto: sanitizePlainText(input.motto || 'Excellence & Character', 160),
    vision: `To nurture confident, knowledgeable, and morally grounded learners at ${school.name}.`,
    mission:
      'To deliver quality education backed by safe facilities, dedicated teachers, and transparent digital management.',
    campus_address: sanitizePlainText(input.campus_address, 300),
    contact_email: input.contact_email.toLowerCase(),
    leadership_email: (input.leadership_email || input.contact_email).toLowerCase(),
    phone_primary: phone,
    whatsapp_number: whatsapp,
    school_code: schoolCode,
    ai_token_balance: aiCreditsGranted,
    campus_count: 1,
    ai_credit_pack: tierSpec.aiPackCompat,
    privacy_notice: region.privacyNotice,
    portal_toggles: {
      billing_plan: { tierId, cycle: billingCycle },
      region: {
        countryCode: region.countryCode,
        countryName: region.countryName,
        currencyCode,
        timezone: safeTimezone,
      },
    },
    bank_payment_instructions:
      'Pay school fees online with instant official receipts or record payments at the school bursary.',
  });

  // Programs & classes
  let sortOrder = 1;
  for (let i = 0; i < preset.programs.length; i += 1) {
    const p = preset.programs[i]!;
    await admin.from('programs').insert({
      school_id: schoolId,
      slug: p.slug,
      title: p.title,
      age_or_grade_range: p.range,
      summary: p.summary,
      curriculum_highlights: p.highlights,
      class_levels: p.levels,
      sort_order: i + 1,
    });
    for (const lvl of p.levels) {
      await admin.from('school_classes').insert({
        school_id: schoolId,
        name: lvl,
        section: p.title,
        sort_order: sortOrder++,
      });
    }
  }

  for (let i = 0; i < preset.fees.length; i += 1) {
    const f = preset.fees[i]!;
    await admin.from('fee_items').insert({
      school_id: schoolId,
      section: f.section,
      class_group: f.class_group,
      title: f.title,
      amount_kobo: f.amount_kobo,
      levy_kobo: f.levy_kobo,
      notes: 'Update exact termly fees in Bursary & Accounts.',
      sort_order: i + 1,
    });
  }

  const currentYear = new Date().getFullYear();
  await admin.from('admission_sessions').insert({
    school_id: schoolId,
    name: `${currentYear}/${currentYear + 1} Academic Session`,
    starts_on: `${currentYear}-09-01`,
    is_open: true,
    application_fee_kobo: 0,
  });

  const { data: acadSession } = await admin
    .from('academic_sessions')
    .insert({
      school_id: schoolId,
      name: `${currentYear}/${currentYear + 1} Academic Session`,
      starts_on: `${currentYear}-09-01`,
      ends_on: `${currentYear + 1}-07-31`,
      is_current: true,
    })
    .select('id')
    .single();

  if (acadSession) {
    await admin.from('terms').insert([
      {
        school_id: schoolId,
        session_id: acadSession.id,
        name: 'First Term',
        starts_on: `${currentYear}-09-01`,
        ends_on: `${currentYear}-12-15`,
        next_term_begins_on: `${currentYear + 1}-01-10`,
        is_current: true,
      },
      {
        school_id: schoolId,
        session_id: acadSession.id,
        name: 'Second Term',
        starts_on: `${currentYear + 1}-01-10`,
        ends_on: `${currentYear + 1}-04-10`,
        next_term_begins_on: `${currentYear + 1}-04-28`,
        is_current: false,
      },
      {
        school_id: schoolId,
        session_id: acadSession.id,
        name: 'Third Term',
        starts_on: `${currentYear + 1}-04-28`,
        ends_on: `${currentYear + 1}-07-25`,
        next_term_begins_on: `${currentYear + 1}-09-07`,
        is_current: false,
      },
    ]);
  }

  await admin.from('subjects').insert(
    CORE_SUBJECTS.map((s) => ({
      school_id: schoolId,
      name: s.name,
      code: s.code,
      section: s.section,
    }))
  );

  await admin.from('result_auto_comments').insert([
    {
      school_id: schoolId,
      min_score: 0,
      max_score: 39,
      next_term_bill_note: 'Please settle outstanding term balance at the Bursary.',
      class_teacher_comment: 'Needs closer revision and extra guided support.',
      principal_comment: 'Fair attempt. Encourage daily reading practice at home.',
    },
    {
      school_id: schoolId,
      min_score: 40,
      max_score: 69,
      next_term_bill_note: 'Next term fees schedule available on the Portal.',
      class_teacher_comment: 'Good effort; can achieve even higher with consistency.',
      principal_comment: 'A commendable term performance.',
    },
    {
      school_id: schoolId,
      min_score: 70,
      max_score: 100,
      next_term_bill_note: 'Next term fees schedule available on the Portal.',
      class_teacher_comment: 'Outstanding academic performance and conduct!',
      principal_comment: 'Excellent work — keep striving for excellence.',
    },
  ]);

  await admin.from('notices').insert({
    school_id: schoolId,
    title: `Welcome to ${school.name}`,
    body: 'Our online admissions, result checker, CBT exams, e-Learning lessons, and school fee payment portal are now live.',
    category: 'general',
    status: 'published',
    pinned: true,
    published_at: new Date().toISOString(),
  });

  // Create or link the School Owner (always send branded Resend emails — never Supabase default mailer)
  let ownerStatus = 'not_requested';
  const ownerEmail = (input.leadership_email || '').trim().toLowerCase();
  const ownerName = sanitizePlainText(input.owner_name || 'School Owner', 120);

  if (ownerEmail) {
    let ownerUserId: string | null = null;

    if (input.owner_password) {
      const { data: createdOwner, error: ownErr } = await admin.auth.admin.createUser({
        email: ownerEmail,
        password: input.owner_password,
        email_confirm: true,
        user_metadata: {
          full_name: ownerName,
          approval_status: 'approved',
        },
      });
      if (!ownErr && createdOwner.user) {
        ownerUserId = createdOwner.user.id;
        ownerStatus = 'created_with_password';
      } else {
        const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
        ownerUserId =
          list.users.find((u) => (u.email || '').toLowerCase() === ownerEmail)?.id ?? null;
        ownerStatus = ownerUserId ? 'linked_existing' : 'invite_failed';
      }
    } else {
      // Use generateLink + Resend instead of inviteUserByEmail so emails originate from noreply@apexium.com.ng
      const { data: inviteLink, error: linkErr } = await admin.auth.admin.generateLink({
        type: 'invite',
        email: ownerEmail,
        options: {
          redirectTo: `${siteUrl}/auth/callback?next=/auth/reset-password`,
        },
      });

      if (!linkErr && inviteLink?.user) {
        ownerUserId = inviteLink.user.id;
        ownerStatus = 'invited';
        const hashedToken = inviteLink.properties?.hashed_token;
        const actionUrl = hashedToken
          ? `${siteUrl}/auth/reset-password?token_hash=${encodeURIComponent(hashedToken)}&type=invite`
          : inviteLink.properties?.action_link;
        if (actionUrl) {
          await sendBrandedEmail({
            to: ownerEmail,
            fromName: 'Apexium School OS',
            subject: `You're Invited to Manage ${school.name}`,
            heading: `Welcome to ${school.name}`,
            bodyHtml: `
              <p>Dear ${ownerName},</p>
              <p>Your school website, student portal, CBT exams, and bursary platform for <strong>${school.name}</strong> has been created.</p>
              <p>Click the button below to set your password and open your Staff Admin Dashboard:</p>
            `,
            bodyText: `Dear ${ownerName},\n\nYour school platform for ${school.name} is ready.\nSet your password here: ${actionUrl}\n\nWebsite: ${websiteUrl}\nPortal: ${portalUrl}`,
            ctaLabel: 'Set Password & Open Dashboard',
            ctaUrl: actionUrl,
          }).catch(() => {});
        }
      } else {
        const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
        ownerUserId =
          list.users.find((u) => (u.email || '').toLowerCase() === ownerEmail)?.id ?? null;
        ownerStatus = ownerUserId ? 'linked_existing' : 'invite_failed';
      }
    }

    const ownerDob = normalizeIsoDateOrNull(input.owner_date_of_birth);
    if (ownerUserId) {
      await admin.from('school_members').upsert(
        { school_id: schoolId, user_id: ownerUserId, role: 'owner', deleted_at: null },
        { onConflict: 'school_id,user_id' }
      );
      await admin.from('staff_profiles').insert({
        school_id: schoolId,
        user_id: ownerUserId,
        full_name: ownerName,
        role_title: 'School Owner / Proprietress',
        phone,
        date_of_birth: ownerDob,
        is_active: true,
        permissions: {
          approval_status: 'approved',
          email: ownerEmail,
          can_process_results: true,
          can_create_cbt: true,
          can_mark_attendance: true,
          can_post_timeline: true,
        },
      });
    }
    await admin.from('leadership_profiles').insert({
      school_id: schoolId,
      full_name: ownerName,
      title: 'Proprietor / Head of School',
      bio: `Leading ${school.name} with a commitment to academic distinction and character.`,
      email: ownerEmail,
      date_of_birth: ownerDob,
      sort_order: 1,
    });

    await enqueueNotification({
      schoolId,
      channel: 'email',
      recipient: ownerEmail,
      template: 'school_onboarded',
      payload: {
        school_name: school.name,
        school_slug: school.slug,
        owner_name: ownerName,
        plan_label: planSummaryLabel,
        ai_credits: aiCreditsGranted,
        country_name: region.countryName,
      },
      idempotencyKey: `school_onboarded:${schoolId}:owner`,
      sendNow: true,
    });
  }

  if (input.source === 'public_self_onboard') {
    const alertPayload = {
      school_name: school.name,
      secondary_name: input.secondary_name ? sanitizePlainText(input.secondary_name, 140) : '',
      school_slug: school.slug,
      motto: sanitizePlainText(input.motto || 'Excellence & Character', 160),
      campus_address: sanitizePlainText(input.campus_address, 300),
      contact_email: input.contact_email.toLowerCase(),
      phone_primary: phone,
      whatsapp_number: whatsapp,
      preset: input.preset,
      plan_tier: tierSpec.name,
      billing_cycle: billingCycle,
      plan_label: planSummaryLabel,
      country_name: region.countryName,
      currency_code: currencyCode,
      ai_credits: aiCreditsGranted,
      owner_name: ownerName,
      owner_email: ownerEmail || input.contact_email.toLowerCase(),
    };

    await enqueueNotification({
      schoolId,
      channel: 'email',
      recipient: getPlatformInfoEmail(),
      template: 'new_school_admin_alert',
      payload: alertPayload,
      idempotencyKey: `school_onboarded:${schoolId}:info_email`,
      sendNow: true,
    });

    await enqueueNotification({
      schoolId,
      channel: 'email',
      recipient: getSuperAdminAlertEmail(),
      template: 'new_school_admin_alert',
      payload: alertPayload,
      idempotencyKey: `school_onboarded:${schoolId}:super_admin`,
      sendNow: true,
    });
  }

  await writeAuditLog({
    schoolId,
    actorUserId: input.actorUserId,
    action: input.source === 'public_self_onboard' ? 'school.self_onboarded' : 'school.onboarded_wizard',
    targetTable: 'schools',
    targetId: schoolId,
    metadata: { preset: input.preset, ownerStatus },
  });

  // Track every onboarded school owner in Apexium's platform-level CRM (school_id = null)
  await upsertCrmLead({
    schoolId: null,
    email: ownerEmail || input.contact_email.toLowerCase(),
    fullName: ownerEmail ? ownerName : cleanName,
    phone,
    segment: 'school_owner',
    tags: [
      input.source || 'self_onboard',
      `preset-${input.preset}`,
      `tier-${tierId}`,
      `cycle-${billingCycle}`,
      `country-${region.countryCode.toLowerCase()}`,
      String(school.slug),
    ],
    stage: 'converted',
    source: input.source || 'self_onboard',
    metadata: {
      school_id: schoolId,
      school_name: String(school.name),
      slug: String(school.slug),
      preset: input.preset,
      tier_id: tierId,
      billing_cycle: billingCycle,
      country_code: region.countryCode,
      currency_code: currencyCode,
      ai_credits: aiCreditsGranted,
    },
  });

  return {
    ok: true,
    schoolId,
    slug: String(school.slug),
    name: String(school.name),
    ownerStatus,
    websiteUrl,
    portalUrl,
    adminUrl,
    tierId,
    tierName: tierSpec.name,
    billingCycle,
    aiCreditsGranted,
    currencyCode,
    postTrialPriceLabel,
  };
}
