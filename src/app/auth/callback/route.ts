import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>(['recovery', 'invite', 'magiclink', 'email']);

/**
 * Supabase Auth callback supporting both PKCE (`code`) and token-hash (`token_hash` + `type`).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const typeParam = searchParams.get('type') as EmailOtpType | null;
  const nextRaw = searchParams.get('next') ?? '/admin';
  const safeNext = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/admin';

  if (code) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.exchangeCodeForSession(code);
  } else if (tokenHash && typeParam && ALLOWED_OTP_TYPES.has(typeParam)) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.verifyOtp({ token_hash: tokenHash, type: typeParam });
  }

  return NextResponse.redirect(new URL(safeNext, request.url));
}
