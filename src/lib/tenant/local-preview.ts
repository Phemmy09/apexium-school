import 'server-only';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getPublicEnv } from '@/lib/env';
import { onboardSchoolSchema } from '@/lib/validation/schemas';
import type { SchoolContext } from '@/types/database';

type GenericRow = Record<string, unknown>;

export const LOCAL_PREVIEW_COOKIE = 'school_local_preview_session';

export function isLocalPreviewMode(): boolean {
  const env = getPublicEnv();
  return (
    env.NEXT_PUBLIC_APP_ENV === 'local' &&
    env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder')
  );
}

function toPreviewAssetPath(assetFile: string | undefined, slug: string): string | null {
  if (!assetFile) return null;
  return `/preview-assets/${slug}/${path.basename(assetFile)}`;
}

function deterministicSchoolId(slug: string): string {
  let hash = 0;
  for (let i = 0; i < slug.length; i += 1) {
    hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  }
  const hex = hash.toString(16).padStart(8, '0');
  return `00000000-0000-4000-8000-${hex}0000`;
}

export interface LocalPreviewStore {
  context: SchoolContext;
  tables: Record<string, GenericRow[]>;
}

function getStoreDir(): string {
  return path.resolve(process.cwd(), '.local-preview-db');
}

function getStoreFile(slug: string): string {
  return path.join(getStoreDir(), `${slug}.json`);
}

function buildSeedStore(slug: string): LocalPreviewStore | null {
  const manifestPath = path.resolve(process.cwd(), 'schools', `${slug}.json`);
  if (!fs.existsSync(manifestPath)) return null;

  const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as unknown;
  const manifest = onboardSchoolSchema.parse(raw);
  const schoolId = deterministicSchoolId(manifest.slug);
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  const sessionId = `${schoolId}-sess-2027`;
  const termId = `${schoolId}-term-1`;

  const classSpecs = [
    { name: 'Creche', section: 'Early Years / Montessori' },
    { name: 'Reception 1', section: 'Early Years / Montessori' },
    { name: 'Reception 2', section: 'Early Years / Montessori' },
    { name: 'Nursery 1', section: 'Early Years / Montessori' },
    { name: 'Nursery 2', section: 'Early Years / Montessori' },
    { name: 'Basic 1', section: 'Primary School (Basic 1–6)' },
    { name: 'Basic 2', section: 'Primary School (Basic 1–6)' },
    { name: 'Basic 3', section: 'Primary School (Basic 1–6)' },
    { name: 'Basic 4', section: 'Primary School (Basic 1–6)' },
    { name: 'Basic 5', section: 'Primary School (Basic 1–6)' },
    { name: 'Basic 6', section: 'Primary School (Basic 1–6)' },
    { name: 'JSS1', section: 'Golden Triumphant College' },
    { name: 'JSS2', section: 'Golden Triumphant College' },
    { name: 'JSS3', section: 'Golden Triumphant College' },
    { name: 'S.S I', section: 'Golden Triumphant College' },
    { name: 'S.S II', section: 'Golden Triumphant College' },
    { name: 'S.S III', section: 'Golden Triumphant College' },
  ];

  // Synthetic demo counts across classes (no real student PII)
  const demoCounts: Record<string, number> = {
    Creche: 2,
    'Reception 1': 10,
    'Reception 2': 14,
    'Nursery 1': 7,
    'Nursery 2': 0,
    'Basic 1': 8,
    'Basic 2': 9,
    'Basic 3': 11,
    'Basic 4': 6,
    'Basic 5': 2,
    'Basic 6': 6,
    JSS1: 7,
    JSS2: 6,
    JSS3: 8,
    'S.S I': 3,
    'S.S II': 1,
    'S.S III': 0,
  };

  const sampleFirst = ['Tolu', 'Chinedu', 'Amina', 'David', 'Zainab', 'Femi', 'Grace', 'Ibrahim', 'Kemi', 'Samuel'];
  const sampleLast = ['Adeyemi', 'Okafor', 'Bello', 'Balogun', 'Eze', 'Oladipo', 'Sadiq', 'Akinola'];

  const students: GenericRow[] = [];
  let seq = 1;
  for (const cls of classSpecs) {
    const count = demoCounts[cls.name] ?? 0;
    for (let i = 0; i < count; i += 1) {
      const id = `${schoolId}-stu-${String(seq).padStart(3, '0')}`;
      const admNo = `GTS-2027-${String(seq).padStart(3, '0')}`;
      const firstName = sampleFirst[(seq - 1) % sampleFirst.length]!;
      const lastName = sampleLast[(seq - 1) % sampleLast.length]!;
      students.push({
        id,
        school_id: schoolId,
        admission_number: admNo,
        first_name: firstName,
        last_name: `${lastName}-${seq}`,
        other_name: '',
        gender: seq % 2 === 0 ? 'Male' : 'Female',
        section: cls.section,
        class_name: cls.name,
        arm_name: 'A',
        photo_path: null,
        guardian_name: `Parent of ${firstName} ${lastName}`,
        guardian_phone: `+234803000${String(1000 + seq)}`,
        guardian_email: `parent${seq}@example.test`,
        qr_token: `QR-${admNo}`,
        attendance_restricted: false,
        status: 'active',
        deleted_at: null,
        created_at: now,
      });
      seq += 1;
    }
  }

  const subjects: GenericRow[] = [
    { id: `${schoolId}-sub-eng`, school_id: schoolId, name: 'English Language', code: 'ENG', section: 'All', deleted_at: null },
    { id: `${schoolId}-sub-mth`, school_id: schoolId, name: 'Mathematics', code: 'MTH', section: 'All', deleted_at: null },
    { id: `${schoolId}-sub-sci`, school_id: schoolId, name: 'Basic Science & Tech', code: 'BST', section: 'All', deleted_at: null },
    { id: `${schoolId}-sub-ict`, school_id: schoolId, name: 'Computer Studies / ICT', code: 'ICT', section: 'All', deleted_at: null },
    { id: `${schoolId}-sub-civ`, school_id: schoolId, name: 'Civic & Moral Education', code: 'CIV', section: 'All', deleted_at: null },
  ];

  const feeStructures: GenericRow[] = classSpecs.map((cls, idx) => {
    const isCollege = cls.section.includes('College');
    const isPrimary = cls.section.includes('Primary');
    const tuition = isCollege ? 9500000 : isPrimary ? 7500000 : 5500000;
    const levy = isCollege ? 1500000 : isPrimary ? 1000000 : 500000;
    return {
      id: `${schoolId}-fs-${idx}`,
      school_id: schoolId,
      term_id: termId,
      section: cls.section,
      class_name: cls.name,
      title: 'First Term Tuition & Development Levy',
      tuition_kobo: tuition,
      levy_kobo: levy,
      total_kobo: tuition + levy,
      line_items: [
        { label: 'Tuition Fee', amount_kobo: tuition },
        { label: 'Development & ICT Levy', amount_kobo: levy },
      ],
      is_active: true,
      deleted_at: null,
    };
  });

  // Seed invoices for first 12 demo students
  const invoices: GenericRow[] = students.slice(0, 12).map((stu, idx) => {
    const fsRow = feeStructures.find((f) => f.class_name === stu.class_name) ?? feeStructures[0]!;
    const total = Number(fsRow.total_kobo);
    const paid = idx < 4 ? total : idx < 7 ? Math.floor(total / 2) : 0;
    return {
      id: `${schoolId}-inv-${idx + 1}`,
      school_id: schoolId,
      student_id: stu.id,
      term_id: termId,
      fee_structure_id: fsRow.id,
      invoice_number: `INV-2027-${String(idx + 1).padStart(4, '0')}`,
      total_amount_kobo: total,
      discount_kobo: 0,
      amount_paid_kobo: paid,
      balance_kobo: Math.max(total - paid, 0),
      status: paid >= total ? 'paid' : paid > 0 ? 'partially_paid' : 'issued',
      due_date: '2027-09-30',
      issued_at: now,
      deleted_at: null,
      created_at: now,
    };
  });

  const payments: GenericRow[] = invoices
    .filter((inv) => Number(inv.amount_paid_kobo) > 0)
    .map((inv, idx) => {
      const stu = students.find((s) => s.id === inv.student_id)!;
      return {
        id: `${schoolId}-pay-${idx + 1}`,
        school_id: schoolId,
        fee_item_id: `${schoolId}-fee-0`,
        invoice_id: inv.id,
        student_id: stu.id,
        reference: `PAY-GTS-DEMO-${idx + 1}`,
        receipt_number: `RCP-2027-${String(idx + 1).padStart(4, '0')}`,
        payer_name: stu.guardian_name,
        payer_email: stu.guardian_email,
        payer_phone: stu.guardian_phone,
        student_name: `${stu.first_name} ${stu.last_name}`,
        student_class: stu.class_name,
        expected_amount_kobo: inv.amount_paid_kobo,
        paid_amount_kobo: inv.amount_paid_kobo,
        payment_method: idx % 2 === 0 ? 'paystack' : 'cash',
        channel: idx % 2 === 0 ? 'card' : 'cash',
        status: 'paid',
        client_uuid: null,
        sync_status: 'synced',
        paid_at: now,
        created_at: now,
      };
    });

  // Seed scores for student #1 (`GTS-2027-001`) so Result Checker works right away
  const firstStudent = students[0]!;
  const studentScores: GenericRow[] = subjects.map((sub, idx) => {
    const ca1 = 16 + (idx % 4);
    const ca2 = 15 + ((idx + 1) % 5);
    const exam = 48 + (idx * 2);
    const total = ca1 + ca2 + exam;
    return {
      id: `${schoolId}-score-${idx}`,
      school_id: schoolId,
      student_id: firstStudent.id,
      term_id: termId,
      subject_id: sub.id,
      ca1_score: ca1,
      ca2_score: ca2,
      exam_score: exam,
      total_score: total,
      grade: total >= 70 ? 'A' : total >= 60 ? 'B' : total >= 50 ? 'C' : total >= 40 ? 'D' : 'F',
      remark: total >= 70 ? 'Excellent' : total >= 60 ? 'Very Good' : 'Good',
      teacher_comment: 'Shows strong curiosity and steady participation.',
      principal_comment: 'Keep building the Golden Legacy!',
      created_at: now,
    };
  });

  const cbtId = `${schoolId}-cbt-1`;
  const cbtAssessments: GenericRow[] = [
    {
      id: cbtId,
      school_id: schoolId,
      title: 'Basic Science & Technology — Weekly Quiz',
      kind: 'cbt',
      class_name: 'Basic 3',
      subject_name: 'Basic Science & Tech',
      duration_minutes: 15,
      status: 'published',
      restrict_to_creator: false,
      created_at: now,
      deleted_at: null,
    },
  ];
  const cbtQuestions: GenericRow[] = [
    {
      id: `${schoolId}-cbtq-1`,
      school_id: schoolId,
      assessment_id: cbtId,
      prompt: 'Which instrument is used to measure temperature?',
      options: ['Thermometer', 'Barometer', 'Ruler', 'Compass'],
      correct_index: 0,
      marks: 2,
      sort_order: 1,
    },
    {
      id: `${schoolId}-cbtq-2`,
      school_id: schoolId,
      assessment_id: cbtId,
      prompt: 'Which part of a plant absorbs water and mineral salts from the soil?',
      options: ['Leaf', 'Stem', 'Root', 'Flower'],
      correct_index: 2,
      marks: 2,
      sort_order: 2,
    },
  ];

  const elearningLessons: GenericRow[] = [
    {
      id: `${schoolId}-el-1`,
      school_id: schoolId,
      title: 'Montessori Phonics: Consonant Blends & Reading Fluency',
      class_name: 'Reception 2',
      subject_name: 'English Language',
      content_body:
        'Objectives: Pupils blend initial consonant sounds (bl, cl, fl, br, cr) using sandpaper letters and picture cards. Practice reading 5 words aloud with your parent.',
      video_url: '',
      access_pin: '',
      watch_count: 14,
      status: 'published',
      created_at: now,
      deleted_at: null,
    },
    {
      id: `${schoolId}-el-2`,
      school_id: schoolId,
      title: 'Fractions & Decimals Foundations (PIN Protected Demo: 1234)',
      class_name: 'Basic 3',
      subject_name: 'Mathematics',
      content_body:
        'Objectives: Convert simple halves, quarters, and tenths into decimal notation and solve everyday Naira money word problems.',
      video_url: '',
      access_pin: '1234',
      watch_count: 9,
      status: 'published',
      created_at: now,
      deleted_at: null,
    },
  ];

  const staffProfiles: GenericRow[] = [
    {
      id: `${schoolId}-staff-1`,
      school_id: schoolId,
      full_name: 'Mrs. Bukola Aladelusi',
      role_title: 'Founder & Proprietress',
      phone: '+2348133540220',
      assigned_classes: ['All Classes'],
      permissions: { can_process_results: true, can_create_cbt: true, can_mark_attendance: true, can_post_timeline: true },
      performance_rating: 100,
      is_active: true,
      deleted_at: null,
    },
    {
      id: `${schoolId}-staff-2`,
      school_id: schoolId,
      full_name: 'Demo Primary Class Teacher',
      role_title: 'Class Teacher (Basic 3)',
      phone: '+2348000000002',
      assigned_classes: ['Basic 3'],
      permissions: { can_process_results: true, can_create_cbt: true, can_mark_attendance: true, can_post_timeline: false },
      performance_rating: 94,
      is_active: true,
      deleted_at: null,
    },
    {
      id: `${schoolId}-staff-3`,
      school_id: schoolId,
      full_name: 'Demo School Bursar',
      role_title: 'Bursar / Accounts Officer',
      phone: '+2348000000003',
      assigned_classes: ['Bursary'],
      permissions: { can_process_results: false, can_create_cbt: false, can_mark_attendance: true, can_post_timeline: false },
      performance_rating: 96,
      is_active: true,
      deleted_at: null,
    },
  ];

  const classrooms: GenericRow[] = [
    { id: `${schoolId}-room-1`, school_id: schoolId, name: 'Reception 2 Hall', qr_code_token: 'CLASS-REC2', active_teacher_name: 'Demo Primary Class Teacher', active_subject: 'Phonics', last_scan_at: now, deleted_at: null },
    { id: `${schoolId}-room-2`, school_id: schoolId, name: 'Basic 3 Room', qr_code_token: 'CLASS-BSC3', active_teacher_name: 'Demo Primary Class Teacher', active_subject: 'Mathematics', last_scan_at: now, deleted_at: null },
    { id: `${schoolId}-room-3`, school_id: schoolId, name: 'JSS1 College Room', qr_code_token: 'CLASS-JSS1', active_teacher_name: '', active_subject: '', last_scan_at: null, deleted_at: null },
  ];

  const attendanceLogs: GenericRow[] = [
    {
      id: `${schoolId}-att-1`,
      school_id: schoolId,
      person_type: 'staff',
      person_id: `${schoolId}-staff-1`,
      person_name: 'Mrs. Bukola Aladelusi',
      class_name: 'Administration',
      attendance_date: today,
      time_in: `${today}T07:35:00.000Z`,
      time_out: null,
      status: 'on_time',
      method: 'qr',
      client_uuid: null,
      sync_status: 'synced',
      created_at: now,
    },
    {
      id: `${schoolId}-att-2`,
      school_id: schoolId,
      person_type: 'staff',
      person_id: `${schoolId}-staff-2`,
      person_name: 'Demo Primary Class Teacher',
      class_name: 'Basic 3',
      attendance_date: today,
      time_in: `${today}T08:12:00.000Z`,
      time_out: null,
      status: 'late',
      method: 'qr',
      client_uuid: null,
      sync_status: 'synced',
      created_at: now,
    },
  ];

  const context: SchoolContext = {
    school: {
      id: schoolId,
      name: manifest.name,
      secondary_name: manifest.secondary_name ?? null,
      slug: manifest.slug,
      status: manifest.status,
      plan_id: null,
      trial_ends_at: null,
      renews_on: null,
      timezone: 'Africa/Lagos',
      created_at: now,
      updated_at: now,
    },
    settings: {
      id: `${schoolId}-settings`,
      school_id: schoolId,
      logo_path: toPreviewAssetPath(manifest.logo_asset_file, manifest.slug),
      stamp_path: null,
      principal_signature_path: null,
      colors: manifest.colors ?? {
        primary: '#C89B3C',
        primaryLight: '#E7C873',
        surfaceDark: '#0D1017',
        surfaceLight: '#FAF7F0',
        accent: '#194D3D',
      },
      tagline: manifest.tagline,
      motto: manifest.motto,
      vision: manifest.vision,
      mission: manifest.mission,
      campus_address: manifest.campus_address,
      same_campus_note: manifest.same_campus_note,
      contact_email: manifest.contact_email,
      leadership_email: manifest.leadership_email,
      phone_primary: manifest.phone_primary,
      whatsapp_number: manifest.whatsapp_number,
      social_links: manifest.social_links,
      school_code: manifest.school_code || 'GTMS-PAPALANTO',
      paystack_subaccount_code: manifest.paystack_subaccount_code,
      monnify_subaccount_code: '',
      bank_account_number: '',
      bank_name: '',
      bank_payment_instructions: manifest.bank_payment_instructions,
      privacy_notice:
        'We process applicant and parent data solely for school admissions and communication in compliance with the Nigeria Data Protection Act (NDPA).',
      ca1_max: 20,
      ca2_max: 20,
      exam_max: 60,
      use_result_pins: false,
      ai_token_balance: 5000,
      portal_toggles: {
        limit_archives_to_admins: false,
        limit_timeline_to_admins: false,
        only_admins_student_chart: false,
        show_first_name_first: false,
        restrict_cbt_to_creator: false,
        show_student_photos_on_reports: true,
        enable_exam_api_access: false,
      },
      feature_flags: {
        paystack_enabled: true,
        monnify_enabled: true,
        admissions_open: true,
        portal_enabled: true,
      },
    },
  };

  return {
    context,
    tables: {
      schools: [context.school as unknown as GenericRow],
      school_settings: [context.settings as unknown as GenericRow],
      programs: manifest.programs.map((p, idx) => ({
        id: `${schoolId}-prog-${idx}`,
        school_id: schoolId,
        slug: p.slug,
        title: p.title,
        age_or_grade_range: p.age_or_grade_range,
        summary: p.summary,
        curriculum_highlights: p.curriculum_highlights,
        class_levels: p.class_levels,
        sort_order: idx + 1,
        deleted_at: null,
      })),
      leadership_profiles: manifest.leadership.map((l, idx) => ({
        id: `${schoolId}-leader-${idx}`,
        school_id: schoolId,
        full_name: l.full_name,
        title: l.title,
        bio: l.bio,
        email: l.email,
        photo_path: toPreviewAssetPath(l.photo_asset_file, manifest.slug),
        sort_order: idx + 1,
        deleted_at: null,
      })),
      notices: manifest.notices.map((n, idx) => ({
        id: `${schoolId}-notice-${idx}`,
        school_id: schoolId,
        title: n.title,
        body: n.body,
        category: n.category,
        status: 'published',
        pinned: n.pinned,
        event_date: n.event_date ?? null,
        published_at: now,
        created_at: now,
        deleted_at: null,
      })),
      gallery_images: manifest.gallery.map((g, idx) => ({
        id: `${schoolId}-gal-${idx}`,
        school_id: schoolId,
        title: g.title,
        caption: g.caption,
        category: g.category,
        media_type: g.media_type,
        storage_path: toPreviewAssetPath(g.asset_file, manifest.slug),
        external_url: g.external_url ?? null,
        is_featured: g.is_featured,
        created_at: now,
        deleted_at: null,
      })),
      admission_sessions: manifest.admission_session
        ? [
            {
              id: `${schoolId}-session-0`,
              school_id: schoolId,
              name: manifest.admission_session.name,
              starts_on: manifest.admission_session.starts_on,
              is_open: manifest.admission_session.is_open,
              application_fee_kobo: manifest.admission_session.application_fee_kobo,
              created_at: now,
              deleted_at: null,
            },
          ]
        : [],
      admission_applications: [],
      fee_items: manifest.fee_items.map((f, idx) => ({
        id: `${schoolId}-fee-${idx}`,
        school_id: schoolId,
        section: f.section,
        class_group: f.class_group,
        title: f.title,
        amount_kobo: f.amount_kobo,
        levy_kobo: f.levy_kobo,
        notes: f.notes,
        is_active: true,
        sort_order: idx + 1,
        deleted_at: null,
      })),
      academic_sessions: [
        {
          id: sessionId,
          school_id: schoolId,
          name: '2027/2028 Academic Session',
          starts_on: '2027-09-01',
          ends_on: '2028-07-25',
          is_current: true,
          deleted_at: null,
        },
      ],
      terms: [
        {
          id: termId,
          school_id: schoolId,
          session_id: sessionId,
          name: 'First Term',
          starts_on: '2027-09-01',
          ends_on: '2027-12-18',
          next_term_begins_on: '2028-01-10',
          is_current: true,
          deleted_at: null,
        },
      ],
      school_classes: classSpecs.map((c, idx) => ({
        id: `${schoolId}-cls-${idx}`,
        school_id: schoolId,
        name: c.name,
        section: c.section,
        sort_order: idx + 1,
        deleted_at: null,
      })),
      school_class_arms: [
        { id: `${schoolId}-arm-1`, school_id: schoolId, class_id: `${schoolId}-cls-0`, name: 'Gold', deleted_at: null },
        { id: `${schoolId}-arm-2`, school_id: schoolId, class_id: `${schoolId}-cls-7`, name: 'Diamond', deleted_at: null },
      ],
      subjects,
      staff_profiles: staffProfiles,
      students,
      result_auto_comments: [
        {
          id: `${schoolId}-ac-1`,
          school_id: schoolId,
          min_score: 0,
          max_score: 39,
          next_term_bill_note: 'Please clear outstanding fees before resumption.',
          class_teacher_comment: 'Needs closer supervision and daily revision.',
          principal_comment: 'Must attend extra coaching next term.',
        },
        {
          id: `${schoolId}-ac-2`,
          school_id: schoolId,
          min_score: 40,
          max_score: 69,
          next_term_bill_note: 'Next term fees schedule attached on the Bursary Portal.',
          class_teacher_comment: 'Good effort; can achieve even higher with consistency.',
          principal_comment: 'A commendable term performance.',
        },
        {
          id: `${schoolId}-ac-3`,
          school_id: schoolId,
          min_score: 70,
          max_score: 100,
          next_term_bill_note: 'Next term fees schedule attached on the Bursary Portal.',
          class_teacher_comment: 'Outstanding academic performance and conduct!',
          principal_comment: 'Excellent work — true Golden Legacy ambassador.',
        },
      ],
      student_scores: studentScores,
      result_access_pins: [
        {
          id: `${schoolId}-pin-1`,
          school_id: schoolId,
          term_id: termId,
          pin_code: 'GTS-PIN-202701',
          student_id: null,
          usage_count: 0,
          max_uses: 5,
          is_active: true,
        },
      ],
      cbt_assessments: cbtAssessments,
      cbt_questions: cbtQuestions,
      cbt_submissions: [],
      elearning_lessons: elearningLessons,
      elearning_lesson_views: [],
      classrooms,
      attendance_logs: attendanceLogs,
      fee_structures: feeStructures,
      invoices,
      payments,
      expenses: [
        {
          id: `${schoolId}-exp-1`,
          school_id: schoolId,
          term_id: termId,
          category: 'Supplies',
          vendor_name: 'Papalanto Stationery Hub',
          description: 'Montessori classroom exercise books & chalk',
          amount_kobo: 2500000,
          payment_method: 'cash',
          expense_date: today,
          client_uuid: null,
          sync_status: 'synced',
          created_at: now,
          deleted_at: null,
        },
      ],
      requisitions: [
        {
          id: `${schoolId}-req-1`,
          school_id: schoolId,
          term_id: termId,
          requisition_number: 'REQ-2027-001',
          department: 'ICT & CBT Lab',
          purpose: 'Printer toner & CBT exam sheets',
          items: [{ name: 'HP Laser Toner', qty: 2, unit_cost_kobo: 1800000 }],
          total_amount_kobo: 3600000,
          status: 'submitted',
          created_at: now,
          deleted_at: null,
        },
      ],
      inventory_items: [
        {
          id: `${schoolId}-invitem-1`,
          school_id: schoolId,
          sku: 'UNI-MONT-01',
          name: 'Montessori Crest Polo & Pinafore/Shorts Set',
          category: 'Uniforms',
          unit_cost_kobo: 650000,
          selling_price_kobo: 950000,
          quantity_on_hand: 24,
          reorder_level: 10,
          deleted_at: null,
        },
        {
          id: `${schoolId}-invitem-2`,
          school_id: schoolId,
          sku: 'BKS-PHON-01',
          name: 'Golden Phonics & Numeracy Workbook',
          category: 'Books',
          unit_cost_kobo: 180000,
          selling_price_kobo: 300000,
          quantity_on_hand: 6,
          reorder_level: 10,
          deleted_at: null,
        },
      ],
      inventory_movements: [],
      ai_generations: [],
      contact_messages: [],
      audit_logs: [],
    },
  };
}

function readPersistedStore(slug: string): LocalPreviewStore | null {
  const filePath = getStoreFile(slug);
  if (fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as LocalPreviewStore;
      if (parsed.tables.school_settings?.[0]) {
        parsed.context.settings = parsed.tables.school_settings[0] as unknown as SchoolContext['settings'];
      }
      return parsed;
    } catch {
      // Rebuild seed if file corrupted
    }
  }
  const seeded = buildSeedStore(slug);
  if (!seeded) return null;
  fs.mkdirSync(getStoreDir(), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(seeded, null, 2));
  return seeded;
}

function writePersistedStore(slug: string, store: LocalPreviewStore): void {
  fs.mkdirSync(getStoreDir(), { recursive: true });
  fs.writeFileSync(getStoreFile(slug), JSON.stringify(store, null, 2));
}

export function loadLocalPreviewTenant(slugOrId: string): LocalPreviewStore | null {
  if (!isLocalPreviewMode()) return null;

  const schoolsDir = path.resolve(process.cwd(), 'schools');
  if (!fs.existsSync(schoolsDir)) return null;

  const files = fs.readdirSync(schoolsDir).filter((f) => f.endsWith('.json'));
  for (const file of files) {
    const slug = file.replace(/\.json$/, '');
    if (slug === slugOrId || deterministicSchoolId(slug) === slugOrId) {
      return readPersistedStore(slug);
    }
  }
  return null;
}

class LocalPreviewQueryBuilder {
  private storeSlug: string;
  private tableName: string;
  private mode: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  private filters: Array<(r: GenericRow) => boolean> = [];
  private payloadRows: GenericRow[] = [];
  private updatePatch: GenericRow = {};
  private onConflictCol: string | null = null;
  private maxRows = 200;
  private sortSpecs: Array<{ col: string; asc: boolean }> = [];

  constructor(storeSlug: string, tableName: string) {
    this.storeSlug = storeSlug;
    this.tableName = tableName;
  }

  select(cols = '*') {
    void cols;
    return this;
  }

  insert(rows: GenericRow | GenericRow[]) {
    this.mode = 'insert';
    this.payloadRows = Array.isArray(rows) ? rows : [rows];
    return this;
  }

  update(patch: GenericRow) {
    this.mode = 'update';
    this.updatePatch = patch;
    return this;
  }

  upsert(rows: GenericRow | GenericRow[], opts?: { onConflict?: string }) {
    this.mode = 'upsert';
    this.payloadRows = Array.isArray(rows) ? rows : [rows];
    this.onConflictCol = opts?.onConflict ?? null;
    return this;
  }

  delete() {
    this.mode = 'delete';
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push((r) => r[col] === val);
    return this;
  }

  in(col: string, vals: unknown[]) {
    this.filters.push((r) => vals.includes(r[col]));
    return this;
  }

  is(col: string, val: unknown) {
    this.filters.push((r) => (r[col] ?? null) === val);
    return this;
  }

  not(col: string, _op: string, val: unknown) {
    this.filters.push((r) => r[col] !== val);
    return this;
  }

  lt(col: string, val: unknown) {
    this.filters.push((r) => String(r[col] ?? '') < String(val));
    return this;
  }

  lte(col: string, val: unknown) {
    this.filters.push((r) => String(r[col] ?? '') <= String(val));
    return this;
  }

  gte(col: string, val: unknown) {
    this.filters.push((r) => String(r[col] ?? '') >= String(val));
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.sortSpecs.push({ col, asc: opts?.ascending !== false });
    return this;
  }

  limit(n: number) {
    this.maxRows = n;
    return this;
  }

  private execute(): { data: GenericRow[]; error: null } {
    const store = readPersistedStore(this.storeSlug);
    if (!store) return { data: [], error: null };
    if (!store.tables[this.tableName]) {
      store.tables[this.tableName] = [];
    }
    const table = store.tables[this.tableName]!;
    const matches = (r: GenericRow) => this.filters.every((fn) => fn(r));
    const now = new Date().toISOString();

    const withGenerated = (row: GenericRow): GenericRow => {
      if (this.tableName === 'fee_structures' && row.total_kobo === undefined) {
        return { ...row, total_kobo: Number(row.tuition_kobo ?? 0) + Number(row.levy_kobo ?? 0) };
      }
      if (this.tableName === 'student_scores' && row.total_score === undefined) {
        return {
          ...row,
          total_score:
            Number(row.ca1_score ?? 0) + Number(row.ca2_score ?? 0) + Number(row.exam_score ?? 0),
        };
      }
      return row;
    };

    if (this.mode === 'insert') {
      const inserted = this.payloadRows.map((row) =>
        withGenerated({
          id: (row.id as string) || crypto.randomUUID(),
          created_at: now,
          updated_at: now,
          deleted_at: null,
          ...row,
        })
      );
      table.push(...inserted);
      writePersistedStore(this.storeSlug, store);
      return { data: inserted, error: null };
    }

    if (this.mode === 'upsert') {
      const upserted: GenericRow[] = [];
      for (const row of this.payloadRows) {
        const conflictCols = this.onConflictCol ? this.onConflictCol.split(',').map((c) => c.trim()) : ['id'];
        const existingIdx = table.findIndex((existing) =>
          conflictCols.every((c) => existing[c] !== undefined && existing[c] === row[c])
        );
        if (existingIdx >= 0) {
          table[existingIdx] = withGenerated({ ...table[existingIdx], ...row, updated_at: now });
          upserted.push(table[existingIdx]!);
        } else {
          const created = withGenerated({
            id: (row.id as string) || crypto.randomUUID(),
            created_at: now,
            updated_at: now,
            deleted_at: null,
            ...row,
          });
          table.push(created);
          upserted.push(created);
        }
      }
      writePersistedStore(this.storeSlug, store);
      return { data: upserted, error: null };
    }

    if (this.mode === 'update') {
      const updated: GenericRow[] = [];
      for (let i = 0; i < table.length; i += 1) {
        if (matches(table[i]!)) {
          table[i] = { ...table[i], ...this.updatePatch, updated_at: now };
          updated.push(table[i]!);
        }
      }
      if (this.tableName === 'school_settings' && updated[0]) {
        store.context.settings = updated[0] as unknown as SchoolContext['settings'];
      }
      writePersistedStore(this.storeSlug, store);
      return { data: updated, error: null };
    }

    if (this.mode === 'delete') {
      const removed = table.filter(matches);
      store.tables[this.tableName] = table.filter((r) => !matches(r));
      writePersistedStore(this.storeSlug, store);
      return { data: removed, error: null };
    }

    let rows = table.filter(matches);
    if (this.sortSpecs.length > 0) {
      rows = [...rows].sort((a, b) => {
        for (const { col, asc } of this.sortSpecs) {
          const av = a[col];
          const bv = b[col];
          if (av === bv) continue;
          if (av == null) return 1;
          if (bv == null) return -1;
          if (typeof av === 'boolean' && typeof bv === 'boolean') {
            const cmp = Number(av) - Number(bv);
            if (cmp !== 0) return asc ? cmp : -cmp;
          } else if (typeof av === 'number' && typeof bv === 'number') {
            const cmp = av - bv;
            if (cmp !== 0) return asc ? cmp : -cmp;
          } else {
            const cmp = String(av).localeCompare(String(bv));
            if (cmp !== 0) return asc ? cmp : -cmp;
          }
        }
        return 0;
      });
    }
    return { data: rows.slice(0, this.maxRows), error: null };
  }

  async maybeSingle() {
    const res = this.execute();
    return { data: res.data[0] ?? null, error: null };
  }

  async single() {
    const res = this.execute();
    return {
      data: res.data[0] ?? null,
      error: res.data[0] ? null : { message: 'Not found', code: 'PGRST116' },
    };
  }

  then<TResult1 = { data: GenericRow[]; error: null }>(
    onfulfilled?: ((value: { data: GenericRow[]; error: null }) => TResult1 | PromiseLike<TResult1>) | null
  ) {
    const result = this.execute();
    return Promise.resolve(result).then(onfulfilled);
  }
}

export function createLocalPreviewClient(schoolIdOrSlug: string): SupabaseClient {
  const tenant = loadLocalPreviewTenant(schoolIdOrSlug);
  const slug = tenant?.context.school.slug ?? 'golden-triumphant';
  const client = {
    from(tableName: string) {
      return new LocalPreviewQueryBuilder(slug, tableName);
    },
    async rpc(fnName: string, args: Record<string, unknown>) {
      if (fnName === 'apply_payment_to_invoice') {
        const store = readPersistedStore(slug);
        if (!store) return { data: null, error: { message: 'Store missing' } };
        const pSchoolId = String(args.p_school_id ?? '');
        const pPaymentId = String(args.p_payment_id ?? '');
        const payments = store.tables.payments ?? [];
        const invoices = store.tables.invoices ?? [];
        const payment = payments.find((p) => p.id === pPaymentId && p.school_id === pSchoolId);
        if (!payment) return { data: null, error: { message: 'Payment not found' } };
        let receipt = String(payment.receipt_number ?? '');
        if (!receipt) {
          receipt = `RCP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${pPaymentId.slice(0, 6).toUpperCase()}`;
          payment.receipt_number = receipt;
        }
        if (payment.invoice_id) {
          const inv = invoices.find((i) => i.id === payment.invoice_id && i.school_id === pSchoolId);
          if (inv) {
            const paidSum = payments
              .filter((p) => p.school_id === pSchoolId && p.invoice_id === inv.id && p.status === 'paid')
              .reduce((acc, p) => acc + Number(p.paid_amount_kobo ?? p.expected_amount_kobo ?? 0), 0);
            const netDue = Math.max(Number(inv.total_amount_kobo) - Number(inv.discount_kobo ?? 0), 0);
            inv.amount_paid_kobo = paidSum;
            inv.balance_kobo = Math.max(netDue - paidSum, 0);
            inv.status = paidSum >= netDue ? 'paid' : paidSum > 0 ? 'partially_paid' : 'issued';
          }
        }
        writePersistedStore(slug, store);
        return { data: receipt, error: null };
      }
      return { data: null, error: null };
    },
  };
  return client as unknown as SupabaseClient;
}
