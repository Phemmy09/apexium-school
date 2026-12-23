import { NextResponse, type NextRequest } from 'next/server';
import { detectVisitorRegionFromHeaders } from '@/lib/geo/detect-server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const overrideCountry =
    req.nextUrl.searchParams.get('country') || req.nextUrl.searchParams.get('region');
  const profile = await detectVisitorRegionFromHeaders(req.headers, overrideCountry);

  return NextResponse.json(
    { ok: true, data: profile },
    {
      headers: {
        'Cache-Control': 'private, no-store',
      },
    }
  );
}
