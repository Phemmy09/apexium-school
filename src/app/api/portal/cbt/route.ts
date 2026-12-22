import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createLocalPreviewClient, isLocalPreviewMode } from '@/lib/tenant/local-preview';

const submitSchema = z.object({
  school_slug: z.string().min(2).max(63),
  assessment_id: z.string().min(3),
  admission_number: z.string().trim().min(3).max(50),
  answers: z.array(z.number().int().min(-1).max(5)),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON.' } }, { status: 400 });
  }

  const parsed = submitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: { code: 'VALIDATION', message: 'Enter admission number and answers.' } }, { status: 400 });
  }

  const ctx = await getCurrentSchool(parsed.data.school_slug);
  if (!ctx) {
    return NextResponse.json({ ok: false, error: { code: 'NOT_FOUND', message: 'School not found.' } }, { status: 404 });
  }

  const db = isLocalPreviewMode() ? createLocalPreviewClient(ctx.school.id) : createSupabaseAdminClient();
  const schoolId = ctx.school.id;

  const { data: student } = await db
    .from('students')
    .select('id, first_name, last_name')
    .eq('school_id', schoolId)
    .eq('admission_number', parsed.data.admission_number.toUpperCase())
    .is('deleted_at', null)
    .maybeSingle();

  if (!student) {
    return NextResponse.json(
      { ok: false, error: { code: 'STUDENT_NOT_FOUND', message: 'Student Admission Number not found.' } },
      { status: 404 }
    );
  }

  const { data: questions } = await db
    .from('cbt_questions')
    .select('id, correct_index, marks')
    .eq('school_id', schoolId)
    .eq('assessment_id', parsed.data.assessment_id)
    .order('sort_order', { ascending: true })
    .limit(100);

  const qList = (questions ?? []) as Array<{ id: string; correct_index: number; marks: number }>;
  let score = 0;
  let totalMarks = 0;

  qList.forEach((q, idx) => {
    totalMarks += Number(q.marks ?? 1);
    if (parsed.data.answers[idx] === q.correct_index) {
      score += Number(q.marks ?? 1);
    }
  });

  await db
    .from('cbt_submissions')
    .upsert(
      {
        school_id: schoolId,
        assessment_id: parsed.data.assessment_id,
        student_id: student.id,
        answers: parsed.data.answers,
        score,
        total_marks: totalMarks,
        submitted_at: new Date().toISOString(),
      },
      { onConflict: 'school_id,assessment_id,student_id' }
    );

  return NextResponse.json({
    ok: true,
    data: {
      student_name: `${student.first_name} ${student.last_name}`,
      score,
      total_marks: totalMarks,
    },
  });
}
