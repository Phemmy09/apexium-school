import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { getPlatformSiteUrl, sendBrandedEmail } from '@/lib/notifications/outbox';
import { logEvent } from '@/lib/security/logger';

const forgotSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(160),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON request.' } },
      { status: 400 }
    );
  }

  const parsed = forgotSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'VALIDATION',
          message: parsed.error.issues[0]?.message || 'Enter a valid email address.',
        },
      },
      { status: 400 }
    );
  }

  const rate = await checkRateLimit({
    schoolId: 'platform',
    action: 'forgot_password',
    ip,
    limit: 5,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: { code: 'RATE_LIMITED', message: 'Too many reset requests. Please wait a minute.' },
      },
      { status: 429 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const siteUrl = getPlatformSiteUrl();
  const redirectTo = `${siteUrl}/auth/callback?next=/auth/reset-password`;

  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.auth.admin.generateLink({
      type: 'recovery',
      email,
      options: { redirectTo },
    });

    const hashedToken = data?.properties?.hashed_token;
    const actionLink = hashedToken
      ? `${siteUrl}/auth/reset-password?token_hash=${encodeURIComponent(hashedToken)}&type=recovery`
      : data?.properties?.action_link;

    if (!error && actionLink) {
      await sendBrandedEmail({
        to: email,
        fromName: 'Apexium School OS',
        subject: 'Reset Your Password — Apexium School OS',
        heading: 'Reset Your Password',
        bodyHtml: `
          <p>We received a request to reset the password for <strong>${email}</strong> on Apexium School OS.</p>
          <p>Click the button below to choose a new password. This secure link expires shortly.</p>
          <p style="font-size:12px;color:#64748B;">If you didn't request a password reset, you can safely ignore this email — your account remains secure.</p>
        `,
        bodyText: `We received a request to reset your password for ${email} on Apexium School OS.\n\nReset your password here: ${actionLink}\n\nIf you did not request this, you can safely ignore this email.`,
        ctaLabel: 'Reset My Password',
        ctaUrl: actionLink,
      });
    } else if (error) {
      logEvent('info', 'forgot_password_no_link', {
        route: '/api/auth/forgot-password',
        code: error.code || 'lookup_skipped',
      });
    }
  } catch (err) {
    logEvent('error', 'forgot_password_send_failed', {
      route: '/api/auth/forgot-password',
      code: err instanceof Error ? err.name : 'unknown',
    });
  }

  // Always return 200 to prevent account enumeration
  return NextResponse.json({ ok: true, data: { sent: true } });
}
