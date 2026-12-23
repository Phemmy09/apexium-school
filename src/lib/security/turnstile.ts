import 'server-only';
import { getPublicEnv, getServerEnv } from '@/lib/env';

const CLOUDFLARE_TEST_SECRET = '1x0000000000000000000000000000000AA';

/**
 * Verify Cloudflare Turnstile CAPTCHA token on public form submissions.
 */
export async function verifyTurnstileToken(token: string, remoteIp?: string): Promise<boolean> {
  const serverEnv = getServerEnv();
  const publicEnv = getPublicEnv();

  // Allow missing token only in local environment when unconfigured or using Cloudflare's official test secret
  if (!serverEnv.TURNSTILE_SECRET_KEY) {
    return publicEnv.NEXT_PUBLIC_APP_ENV === 'local';
  }

  if (serverEnv.TURNSTILE_SECRET_KEY === CLOUDFLARE_TEST_SECRET && !token) {
    return publicEnv.NEXT_PUBLIC_APP_ENV === 'local';
  }

  if (!token) return false;

  try {
    const body = new URLSearchParams({
      secret: serverEnv.TURNSTILE_SECRET_KEY,
      response: token,
      ...(remoteIp ? { remoteip: remoteIp } : {}),
    });

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(5_000),
    });

    if (!res.ok) return false;
    const json = (await res.json()) as { success?: boolean };
    return Boolean(json.success);
  } catch {
    return false;
  }
}
