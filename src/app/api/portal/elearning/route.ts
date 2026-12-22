import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createLocalPreviewClient, isLocalPreviewMode } from '@/lib/tenant/local-preview';

const unlockSchema = z.object({
  school_slug: z.string().min(2).max(63),
  lesson_id: z.string().min(3),
  access_pin: z.string().trim().optional().default(''),
  admission_number: z.string().trim().optional().default(''),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON.' } }, { status: 400 });
  }

  const parsed = unlockSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: { code: 'VALIDATION', message: 'Invalid lesson request.' } }, { status: 400 });
  }

  const ctx = await getCurrentSchool(parsed.data.school_slug);
  if (!ctx) return NextResponse.json({ ok: false, error: { code: 'NOT_FOUND', message: 'School not found.' } }, { status: 404 });

  const db = isLocalPreviewMode() ? createLocalPreviewClient(ctx.school.id) : createSupabaseAdminClient();
  const { data: lesson } = await db
    .from('elearning_lessons')
    .select('id, title, class_name, subject_name, content_body, video_url, access_pin, watch_count')
    .eq('school_id', ctx.school.id)
    .eq('id', parsed.data.lesson_id)
    .eq('status', 'published')
    .is('deleted_at', null)
    .maybeSingle();

  if (!lesson) {
    return NextResponse.json({ ok: false, error: { code: 'NOT_FOUND', message: 'Lesson not found.' } }, { status: 404 });
  }

  if (lesson.access_pin && lesson.access_pin !== parsed.data.access_pin) {
    return NextResponse.json(
      { ok: false, error: { code: 'PIN_REQUIRED', message: 'Incorrect lesson access PIN.' } },
      { status: 403 }
    );
  }

  const nextCount = Number(lesson.watch_count ?? 0) + 1;
  await db
    .from('elearning_lessons')
    .update({ watch_count: nextCount })
    .eq('id', lesson.id)
    .eq('school_id', ctx.school.id);

  return NextResponse.json({
    ok: true,
    data: {
      id: lesson.id,
      title: lesson.title,
      class_name: lesson.class_name,
      subject_name: lesson.subject_name,
      content_body: lesson.content_body,
      video_url: lesson.video_url,
      watch_count: nextCount,
    },
  });
}
