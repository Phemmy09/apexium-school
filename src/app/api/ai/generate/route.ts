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

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { data: settingsRow } = await client
    .from('school_settings')
    .select('ai_token_balance')
    .eq('school_id', schoolId)
    .maybeSingle();

  const currentBalance = Number(settingsRow?.ai_token_balance ?? 1000);
  if (currentBalance <= 0) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'AI_CREDITS_EXHAUSTED',
          message: 'Your monthly AI credit balance is 0. Upgrade your Agentic AI credit pack in Admin → Billing & Plan.',
        },
      },
      { status: 402 }
    );
  }

  const result = await generateTeachingAsset({
    kind: parsed.data.kind,
    className: parsed.data.class_name,
    subjectName: parsed.data.subject_name,
    topic: parsed.data.topic,
    sourceNote: parsed.data.source_note,
  });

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

  await client
    .from('school_settings')
    .update({ ai_token_balance: Math.max(0, currentBalance - 1) })
    .eq('school_id', schoolId);

  return NextResponse.json({ ok: true, data: result });
}
