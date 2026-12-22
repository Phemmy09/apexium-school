import { NextResponse } from 'next/server';
import { isLocalPreviewMode, LOCAL_PREVIEW_COOKIE } from '@/lib/tenant/local-preview';

export async function POST() {
  if (!isLocalPreviewMode()) {
    return NextResponse.json(
      { ok: false, error: { code: 'FORBIDDEN', message: 'Local preview login is disabled in staging/production.' } },
      { status: 403 }
    );
  }

  const res = NextResponse.json({ ok: true, data: { slug: 'golden-triumphant' } });
  res.cookies.set(LOCAL_PREVIEW_COOKIE, 'golden-triumphant', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(LOCAL_PREVIEW_COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
