import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getStaffContext } from '@/lib/auth/session';
import { getDbForSchool } from '@/lib/tenant/db';
import { generateTeachingAsset } from '@/lib/ai/assistant';

const aiSchema = z.object({
  kind: z.enum(['lesson_note', 'cbt_questions', 'cbt_from_note']),
  class_name: z.string().trim().min(2).max(60),
  subject_name: z.string().trim().min(2).max(100),
  topic: z.string().trim().min(2).max(300),
  source_note: z.string().trim().max(4000).optional(),
});

export async function POST(req: NextRequest) {
  const staff = await getStaffContext();
  if (!staff || (staff.role !== 'owner' && staff.role !== 'editor')) {
    return NextResponse.json({ ok: false, error: { code: 'FORBIDDEN', message: 'Staff sign-in required.' } }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON.' } }, { status: 400 });
  }

  const parsed = aiSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: { code: 'VALIDATION', message: 'Provide class, subject, and topic.' } }, { status: 400 });
  }

  const result = await generateTeachingAsset({
    kind: parsed.data.kind,
    className: parsed.data.class_name,
    subjectName: parsed.data.subject_name,
    topic: parsed.data.topic,
    sourceNote: parsed.data.source_note,
  });

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  await client.from('ai_generations').insert({
    school_id: schoolId,
    kind: parsed.data.kind,
    subject_name: parsed.data.subject_name,
    class_name: parsed.data.class_name,
    topic: parsed.data.topic,
    output_json: result,
    tokens_used: result.provider === 'template_offline' ? 0 : 1,
    created_by: staff.userId,
  });

  return NextResponse.json({ ok: true, data: result });
}
