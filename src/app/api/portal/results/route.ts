import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentSchool, getPublicAssetUrl } from '@/lib/tenant/resolve';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createLocalPreviewClient, isLocalPreviewMode } from '@/lib/tenant/local-preview';
import { checkRateLimit } from '@/lib/security/rate-limit';

const resultLookupSchema = z.object({
  school_slug: z.string().min(2).max(63),
  admission_number: z.string().trim().min(3).max(50),
  pin_code: z.string().trim().max(30).optional().default(''),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON.' } }, { status: 400 });
  }

  const parsed = resultLookupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: 'VALIDATION', message: 'Enter a valid student Admission Number.' } },
      { status: 400 }
    );
  }

  const ctx = await getCurrentSchool(parsed.data.school_slug);
  if (!ctx) {
    return NextResponse.json({ ok: false, error: { code: 'NOT_FOUND', message: 'School not found.' } }, { status: 404 });
  }

  const rate = await checkRateLimit({ schoolId: ctx.school.id, action: 'result_lookup', ip, limit: 20 });
  if (!rate.allowed) {
    return NextResponse.json({ ok: false, error: { code: 'RATE_LIMITED', message: 'Too many lookups. Wait a minute.' } }, { status: 429 });
  }

  const db = isLocalPreviewMode() ? createLocalPreviewClient(ctx.school.id) : createSupabaseAdminClient();
  const schoolId = ctx.school.id;

  const { data: student } = await db
    .from('students')
    .select('id, admission_number, first_name, other_name, last_name, gender, date_of_birth, blood_group, class_name, arm_name, section, photo_path')
    .eq('school_id', schoolId)
    .eq('admission_number', parsed.data.admission_number.toUpperCase())
    .is('deleted_at', null)
    .maybeSingle();

  if (!student) {
    return NextResponse.json(
      { ok: false, error: { code: 'STUDENT_NOT_FOUND', message: 'No student matched that Admission Number.' } },
      { status: 404 }
    );
  }

  // Enforce Result PIN if school enabled `use_result_pins`
  if (ctx.settings.use_result_pins) {
    const pin = parsed.data.pin_code.trim();
    if (!pin) {
      return NextResponse.json(
        { ok: false, error: { code: 'PIN_REQUIRED', message: 'A Result Access PIN is required to view this report card.' } },
        { status: 403 }
      );
    }

    const { data: pinRow } = await db
      .from('result_access_pins')
      .select('id, student_id, usage_count, max_uses, is_active')
      .eq('school_id', schoolId)
      .eq('pin_code', pin)
      .eq('is_active', true)
      .maybeSingle();

    if (!pinRow || (pinRow.student_id && pinRow.student_id !== student.id) || Number(pinRow.usage_count) >= Number(pinRow.max_uses)) {
      return NextResponse.json(
        { ok: false, error: { code: 'INVALID_PIN', message: 'Result Access PIN is invalid or exhausted.' } },
        { status: 403 }
      );
    }

    await db
      .from('result_access_pins')
      .update({
        student_id: student.id,
        usage_count: Number(pinRow.usage_count) + 1,
      })
      .eq('id', pinRow.id)
      .eq('school_id', schoolId);
  }

  const [scoresRes, subjectsRes, termRes, autoCommentsRes, traitsRes] = await Promise.all([
    db
      .from('student_scores')
      .select('subject_id, ca1_score, ca2_score, exam_score, total_score, grade, remark, teacher_comment, principal_comment')
      .eq('school_id', schoolId)
      .eq('student_id', student.id)
      .limit(40),
    db
      .from('subjects')
      .select('id, name, code')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .limit(50),
    db
      .from('terms')
      .select('id, name, next_term_begins_on')
      .eq('school_id', schoolId)
      .eq('is_current', true)
      .maybeSingle(),
    db
      .from('result_auto_comments')
      .select('min_score, max_score, next_term_bill_note, class_teacher_comment, principal_comment')
      .eq('school_id', schoolId)
      .order('min_score', { ascending: true })
      .limit(20),
    db
      .from('student_term_traits')
      .select('punctuality, neatness, leadership, handwriting, sports, conduct')
      .eq('school_id', schoolId)
      .eq('student_id', student.id)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const subjectMap = new Map<string, string>();
  for (const s of (subjectsRes.data ?? []) as Array<{ id: string; name: string }>) {
    subjectMap.set(s.id, s.name);
  }

  const rows = ((scoresRes.data ?? []) as Array<{
    subject_id: string;
    ca1_score: number;
    ca2_score: number;
    exam_score: number;
    total_score: number;
    grade: string;
    remark: string;
    teacher_comment: string;
    principal_comment: string;
  }>).map((r) => ({
    subject: subjectMap.get(r.subject_id) ?? 'Subject',
    ca1: r.ca1_score,
    ca2: r.ca2_score,
    exam: r.exam_score,
    total: r.total_score ?? r.ca1_score + r.ca2_score + r.exam_score,
    grade: r.grade,
    remark: r.remark,
  }));

  const avg = rows.length > 0 ? Math.round(rows.reduce((a, b) => a + b.total, 0) / rows.length) : 0;
  const band = ((autoCommentsRes.data ?? []) as Array<{
    min_score: number;
    max_score: number;
    next_term_bill_note: string;
    class_teacher_comment: string;
    principal_comment: string;
  }>).find((b) => avg >= b.min_score && avg <= b.max_score);

  const showFirst = Boolean(ctx.settings.portal_toggles?.show_first_name_first);
  const middle = typeof student.other_name === 'string' && student.other_name.trim() ? ` ${student.other_name.trim()}` : '';
  const fullName = showFirst
    ? `${student.first_name}${middle} ${student.last_name}`
    : `${student.last_name} ${student.first_name}${middle}`;

  return NextResponse.json({
    ok: true,
    data: {
      school: {
        name: ctx.school.name,
        secondary_name: ctx.school.secondary_name,
        motto: ctx.settings.motto,
        address: ctx.settings.campus_address,
        logo_url: getPublicAssetUrl(ctx.settings.logo_path),
        stamp_url: getPublicAssetUrl(ctx.settings.stamp_path ?? null),
        signature_url: getPublicAssetUrl(ctx.settings.principal_signature_path ?? null),
        ca1_max: ctx.settings.ca1_max ?? 20,
        ca2_max: ctx.settings.ca2_max ?? 20,
        exam_max: ctx.settings.exam_max ?? 60,
        show_student_photo: Boolean(ctx.settings.portal_toggles?.show_student_photos_on_reports ?? true),
      },
      term: termRes.data ?? { name: 'Current Term', next_term_begins_on: null },
      student: {
        admission_number: student.admission_number,
        full_name: fullName,
        class_name: student.class_name,
        arm_name: student.arm_name,
        section: student.section,
        gender: student.gender ?? '',
        date_of_birth: student.date_of_birth ?? null,
        blood_group: student.blood_group ?? '',
        photo_url: getPublicAssetUrl(student.photo_path as string | null),
      },
      scores: rows,
      average: avg,
      traits: traitsRes.data ?? {
        punctuality: 5,
        neatness: 5,
        leadership: 4,
        handwriting: 4,
        sports: 4,
        conduct: 5,
      },
      comments: {
        next_term_bill: band?.next_term_bill_note ?? 'Refer to Bursary fee schedule.',
        class_teacher: scoresRes.data?.[0]?.teacher_comment || band?.class_teacher_comment || 'Good performance.',
        principal: scoresRes.data?.[0]?.principal_comment || band?.principal_comment || 'Keep striving for excellence.',
      },
    },
  });
}
