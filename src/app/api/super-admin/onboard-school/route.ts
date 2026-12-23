import { NextResponse, type NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { isCurrentUserSuperAdmin } from '@/lib/auth/session';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { RESERVED_SLUGS } from '@/lib/tenant/slugs';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { normalizeNigerianPhone } from '@/lib/format';
import { writeAuditLog } from '@/lib/security/audit';

const onboardSchema = z.object({
  name: z.string().trim().min(3, 'Enter the school name.').max(140),
  secondary_name: z.string().trim().max(140).optional().default(''),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Slug must be at least 3 characters.')
    .max(60)
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens.'),
  motto: z.string().trim().max(160).optional().default('Excellence & Character'),
  campus_address: z.string().trim().min(4, 'Enter the campus address.').max(300),
  contact_email: z.string().trim().email('Enter a valid school email.'),
  leadership_email: z.string().trim().email('Enter a valid owner email.').optional().or(z.literal('')),
  phone_primary: z.string().trim().min(6, 'Enter a school phone number.').max(40),
  whatsapp_number: z.string().trim().max(40).optional().default(''),
  preset: z.enum(['unified', 'primary', 'secondary']).default('unified'),
  owner_name: z.string().trim().max(120).optional().default(''),
  owner_password: z.string().max(128).optional().default(''),
});

const PRESET_CONFIG = {
  unified: {
    programs: [
      {
        slug: 'montessori',
        title: 'Early Years / Montessori',
        range: 'Creche, Reception 1–2 & Nursery 1–2',
        summary: 'Safe, engaging early childhood education building phonics, numeracy, and independence.',
        highlights: ['Phonics & Early Reading', 'Practical Life & Sensory Learning', 'Numeracy Foundations'],
        levels: ['Creche', 'Reception 1', 'Reception 2', 'Nursery 1', 'Nursery 2'],
      },
      {
        slug: 'primary',
        title: 'Primary School (Basic 1–6)',
        range: 'Basic 1 – Basic 6',
        summary: 'Strong literacy, numeracy, science, and digital readiness preparing pupils for college.',
        highlights: ['English & Mathematics Mastery', 'Basic Science & ICT', 'Common Entrance Prep'],
        levels: ['Basic 1', 'Basic 2', 'Basic 3', 'Basic 4', 'Basic 5', 'Basic 6'],
      },
      {
        slug: 'college',
        title: 'Secondary College',
        range: 'JSS1 – S.S III',
        summary: 'Structured secondary education preparing students for BECE, WAEC, NECO, and UTME.',
        highlights: ['STEM & Humanities Tracks', 'CBT Exam Prep', 'Career & Moral Mentorship'],
        levels: ['JSS1', 'JSS2', 'JSS3', 'S.S I', 'S.S II', 'S.S III'],
      },
    ],
    fees: [
      { section: 'Early Years / Montessori', class_group: 'Creche & Reception', title: 'Termly Tuition', amount_kobo: 5000000, levy_kobo: 500000 },
      { section: 'Primary School', class_group: 'Basic 1 – Basic 6', title: 'Termly Tuition', amount_kobo: 7500000, levy_kobo: 1000000 },
      { section: 'Secondary College', class_group: 'JSS1 – S.S III', title: 'Termly Tuition', amount_kobo: 9500000, levy_kobo: 1500000 },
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
      { section: 'Early Years / Nursery', class_group: 'Creche – Nursery 2', title: 'Termly Tuition', amount_kobo: 5000000, levy_kobo: 500000 },
      { section: 'Primary School', class_group: 'Basic 1 – Basic 6', title: 'Termly Tuition', amount_kobo: 7000000, levy_kobo: 1000000 },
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
        summary: 'Science, Commercial, and Arts pathways preparing scholars for WAEC, NECO & UTME.',
        highlights: ['Science, Business & Arts Tracks', 'CBT Analytics', 'University Readiness'],
        levels: ['S.S I', 'S.S II', 'S.S III'],
      },
    ],
    fees: [
      { section: 'Junior Secondary', class_group: 'JSS1 – JSS3', title: 'Termly Tuition', amount_kobo: 8500000, levy_kobo: 1200000 },
      { section: 'Senior Secondary', class_group: 'S.S I – S.S III', title: 'Termly Tuition', amount_kobo: 9500000, levy_kobo: 1500000 },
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

export async function POST(req: NextRequest) {
  const superAdmin = await isCurrentUserSuperAdmin();
  if (!superAdmin) {
    return NextResponse.json(
      { ok: false, error: { code: 'FORBIDDEN', message: 'Super Admin access required.' } },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON.' } }, { status: 400 });
  }

  const parsed = onboardSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: 'VALIDATION', message: parsed.error.issues[0]?.message || 'Check school fields.' } },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (RESERVED_SLUGS.has(input.slug)) {
    return NextResponse.json(
      { ok: false, error: { code: 'RESERVED_SLUG', message: 'That school slug is reserved.' } },
      { status: 400 }
    );
  }

  if (input.owner_password && input.owner_password.length < 8) {
    return NextResponse.json(
      { ok: false, error: { code: 'WEAK_PASSWORD', message: 'Owner password must be at least 8 characters.' } },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin.from('schools').select('id').eq('slug', input.slug).maybeSingle();
  if (existing) {
    return NextResponse.json(
      { ok: false, error: { code: 'SLUG_EXISTS', message: `A school with slug "${input.slug}" already exists.` } },
      { status: 409 }
    );
  }

  const { data: school, error: schoolErr } = await admin
    .from('schools')
    .insert({
      name: sanitizePlainText(input.name, 140),
      secondary_name: input.secondary_name ? sanitizePlainText(input.secondary_name, 140) : null,
      slug: input.slug,
      status: 'active',
      timezone: 'Africa/Lagos',
    })
    .select('id, slug, name')
    .single();

  if (schoolErr || !school) {
    return NextResponse.json(
      { ok: false, error: { code: 'DB_ERROR', message: schoolErr?.message || 'Failed creating school.' } },
      { status: 500 }
    );
  }

  const schoolId = String(school.id);
  const phone = normalizeNigerianPhone(input.phone_primary);
  const whatsapp = input.whatsapp_number ? normalizeNigerianPhone(input.whatsapp_number) : phone;
  const schoolCode = input.slug.toUpperCase().slice(0, 20);
  const preset = PRESET_CONFIG[input.preset];

  await admin.from('school_settings').insert({
    school_id: schoolId,
    tagline: `${school.name} — Official Website & Digital School Portal`,
    motto: sanitizePlainText(input.motto || 'Excellence & Character', 160),
    vision: `To nurture confident, knowledgeable, and morally grounded learners at ${school.name}.`,
    mission: `To deliver quality education backed by safe facilities, dedicated teachers, and transparent digital management.`,
    campus_address: sanitizePlainText(input.campus_address, 300),
    contact_email: input.contact_email.toLowerCase(),
    leadership_email: (input.leadership_email || input.contact_email).toLowerCase(),
    phone_primary: phone,
    whatsapp_number: whatsapp,
    school_code: schoolCode,
    bank_payment_instructions: 'Pay school fees online with instant official receipts or record payments at the school bursary.',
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

  // Fee items, admission session, academic session, 3 terms, core courses, auto comments & starter notice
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
      { school_id: schoolId, session_id: acadSession.id, name: 'First Term', starts_on: `${currentYear}-09-01`, ends_on: `${currentYear}-12-15`, next_term_begins_on: `${currentYear + 1}-01-10`, is_current: true },
      { school_id: schoolId, session_id: acadSession.id, name: 'Second Term', starts_on: `${currentYear + 1}-01-10`, ends_on: `${currentYear + 1}-04-10`, next_term_begins_on: `${currentYear + 1}-04-28`, is_current: false },
      { school_id: schoolId, session_id: acadSession.id, name: 'Third Term', starts_on: `${currentYear + 1}-04-28`, ends_on: `${currentYear + 1}-07-25`, next_term_begins_on: `${currentYear + 1}-09-07`, is_current: false },
    ]);
  }

  await admin.from('subjects').insert(
    CORE_SUBJECTS.map((s) => ({ school_id: schoolId, name: s.name, code: s.code, section: s.section }))
  );

  await admin.from('result_auto_comments').insert([
    { school_id: schoolId, min_score: 0, max_score: 39, next_term_bill_note: 'Please settle outstanding term balance at the Bursary.', class_teacher_comment: 'Needs closer revision and extra guided support.', principal_comment: 'Fair attempt. Encourage daily reading practice at home.' },
    { school_id: schoolId, min_score: 40, max_score: 69, next_term_bill_note: 'Next term fees schedule available on the Portal.', class_teacher_comment: 'Good effort; can achieve even higher with consistency.', principal_comment: 'A commendable term performance.' },
    { school_id: schoolId, min_score: 70, max_score: 100, next_term_bill_note: 'Next term fees schedule available on the Portal.', class_teacher_comment: 'Outstanding academic performance and conduct!', principal_comment: 'Excellent work — keep striving for excellence.' },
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

  // Optionally create/link the School Owner right away
  let ownerStatus = 'not_requested';
  if (input.leadership_email) {
    const ownerEmail = input.leadership_email.toLowerCase();
    let ownerUserId: string | null = null;

    if (input.owner_password) {
      const { data: createdOwner, error: ownErr } = await admin.auth.admin.createUser({
        email: ownerEmail,
        password: input.owner_password,
        email_confirm: true,
        user_metadata: {
          full_name: sanitizePlainText(input.owner_name || 'School Owner', 120),
          approval_status: 'approved',
        },
      });
      if (!ownErr && createdOwner.user) {
        ownerUserId = createdOwner.user.id;
        ownerStatus = 'created_with_password';
      } else {
        const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
        ownerUserId = list.users.find((u) => (u.email || '').toLowerCase() === ownerEmail)?.id ?? null;
        ownerStatus = ownerUserId ? 'linked_existing' : 'invite_failed';
      }
    } else {
      const { data: invited } = await admin.auth.admin.inviteUserByEmail(ownerEmail);
      if (invited.user) {
        ownerUserId = invited.user.id;
        ownerStatus = 'invited';
      } else {
        const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
        ownerUserId = list.users.find((u) => (u.email || '').toLowerCase() === ownerEmail)?.id ?? null;
        ownerStatus = ownerUserId ? 'linked_existing' : 'invite_failed';
      }
    }

    if (ownerUserId) {
      await admin.from('school_members').upsert(
        { school_id: schoolId, user_id: ownerUserId, role: 'owner', deleted_at: null },
        { onConflict: 'school_id,user_id' }
      );
      await admin.from('staff_profiles').insert({
        school_id: schoolId,
        user_id: ownerUserId,
        full_name: sanitizePlainText(input.owner_name || 'School Owner', 120),
        role_title: 'School Owner / Proprietress',
        phone,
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
  }

  await writeAuditLog({
    schoolId,
    actorUserId: superAdmin.userId,
    action: 'school.onboarded_wizard',
    targetTable: 'schools',
    targetId: schoolId,
    metadata: { preset: input.preset, ownerStatus },
  });

  revalidatePath('/super-admin');
  return NextResponse.json(
    { ok: true, data: { schoolId, slug: school.slug, ownerStatus } },
    { status: 201 }
  );
}
