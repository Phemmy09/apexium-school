import { NextResponse, type NextRequest } from 'next/server';
import QRCode from 'qrcode';
import { getStaffContext } from '@/lib/auth/session';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { generateRotatingQrToken } from '@/lib/attendance/security';
import { getPlatformSiteUrl } from '@/lib/notifications/outbox';

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('school_slug')?.trim().toLowerCase() ?? '';
  if (!slug) {
    return NextResponse.json(
      { ok: false, error: { code: 'MISSING_SLUG', message: 'Missing school_slug.' } },
      { status: 400 }
    );
  }

  const staff = await getStaffContext(slug);
  if (!staff) {
    return NextResponse.json(
      { ok: false, error: { code: 'UNAUTHORIZED', message: 'Staff sign-in required to open Gate Kiosk.' } },
      { status: 401 }
    );
  }

  const ctx = await getCurrentSchool(slug);
  if (!ctx || ctx.school.id !== staff.schoolId) {
    return NextResponse.json(
      { ok: false, error: { code: 'SCHOOL_NOT_FOUND', message: 'School not found.' } },
      { status: 404 }
    );
  }

  const { token, expiresAtIso, secondsLeft } = generateRotatingQrToken(ctx.school.id, 45);
  const siteUrl = getPlatformSiteUrl();
  const checkInUrl = `${siteUrl}/s/${ctx.school.slug}/check-in?mode=gate&token=${encodeURIComponent(token)}`;
  const qrDataUrl = await QRCode.toDataURL(checkInUrl, {
    width: 360,
    margin: 2,
    errorCorrectionLevel: 'M',
  });

  return NextResponse.json({
    ok: true,
    data: {
      token,
      checkInUrl,
      qrDataUrl,
      expiresAtIso,
      secondsLeft,
      schoolName: ctx.school.name,
    },
  });
}
