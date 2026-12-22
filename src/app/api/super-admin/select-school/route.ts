import { NextResponse, type NextRequest } from 'next/server';
import { isCurrentUserSuperAdmin, SUPER_ADMIN_SCHOOL_COOKIE } from '@/lib/auth/session';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export async function POST(req: NextRequest) {
  const superAdmin = await isCurrentUserSuperAdmin();
  if (!superAdmin) {
    return NextResponse.json({ ok: false, error: 'Super Admin required.' }, { status: 403 });
  }

  const form = await req.formData().catch(() => null);
  const slug = String(form?.get('slug') ?? '').trim();
  if (!slug) {
    return NextResponse.json({ ok: false, error: 'Missing school slug.' }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: school } = await admin.from('schools').select('slug').eq('slug', slug).maybeSingle();
  if (!school) {
    return NextResponse.json({ ok: false, error: 'School not found.' }, { status: 404 });
  }

  const res = NextResponse.redirect(new URL(`/admin?school=${encodeURIComponent(school.slug)}`, req.url), 303);
  res.cookies.set(SUPER_ADMIN_SCHOOL_COOKIE, school.slug, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24,
  });
  return res;
}
