import { NextResponse, type NextRequest } from 'next/server';
import { getPublicEnv } from '@/lib/env';
import { extractSubdomainSlug, RESERVED_SLUGS } from '@/lib/tenant/slugs';

const BYPASS_PREFIXES = ['/api', '/_next', '/admin', '/super-admin', '/s/', '/favicon.ico'];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (BYPASS_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  const host = request.headers.get('host') ?? '';
  const cleanHost = host.split(':')[0]?.toLowerCase() ?? '';
  const platformDomain = getPublicEnv().NEXT_PUBLIC_PLATFORM_DOMAIN.split(':')[0]?.toLowerCase() ?? '';

  // Direct access to platform root (e.g., localhost:3000, platformdomain.com, or *.vercel.app deployment URLs)
  const isPlatformRoot =
    !cleanHost ||
    cleanHost === platformDomain ||
    cleanHost === 'localhost' ||
    cleanHost === '127.0.0.1';
  if (isPlatformRoot) {
    return NextResponse.next();
  }

  // Resolve {slug}.platformdomain.com
  const subSlug = extractSubdomainSlug(host, getPublicEnv().NEXT_PUBLIC_PLATFORM_DOMAIN);
  if (subSlug && !RESERVED_SLUGS.has(subSlug)) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = `/s/${subSlug}${pathname === '/' ? '' : pathname}`;
    return NextResponse.rewrite(rewriteUrl);
  }

  // Treat Vercel deployment/preview URLs as platform root so deployments never 404 before custom DNS is attached
  if (cleanHost.endsWith('.vercel.app')) {
    return NextResponse.next();
  }

  // Custom domain lookup via Supabase REST API (Edge-compatible, short cache)
  const env = getPublicEnv();
  if (!env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder')) {
    try {
      const lookupUrl = `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/school_domains?select=schools!inner(slug)&domain=eq.${encodeURIComponent(cleanHost)}&verified_at=not.is.null&limit=1`;
      const res = await fetch(lookupUrl, {
        headers: {
          apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
          Authorization: `Bearer ${env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
        },
        next: { revalidate: 60 },
      });
      if (res.ok) {
        const rows = (await res.json()) as Array<{ schools?: { slug?: string } }>;
        const matchedSlug = rows[0]?.schools?.slug;
        if (matchedSlug && !RESERVED_SLUGS.has(matchedSlug)) {
          const rewriteUrl = request.nextUrl.clone();
          rewriteUrl.pathname = `/s/${matchedSlug}${pathname === '/' ? '' : pathname}`;
          return NextResponse.rewrite(rewriteUrl);
        }
      }
    } catch {
      // Fall through to 404 on lookup failure
    }
  }

  return new NextResponse('School site not found for this domain.', { status: 404 });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
