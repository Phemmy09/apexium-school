import { NextResponse, type NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { verifyTurnstileToken } from '@/lib/security/turnstile';
import { provisionNewSchool } from '@/lib/tenant/provision';
import { detectVisitorRegionFromHeaders } from '@/lib/geo/detect-server';

const publicOnboardSchema = z.object({
  name: z.string().trim().min(3, 'Enter your school name.').max(140),
  secondary_name: z.string().trim().max(140).optional().default(''),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'URL slug must be at least 3 characters.')
    .max(60)
    .regex(/^[a-z0-9-]+$/, 'URL slug may only contain lowercase letters, numbers, and hyphens.'),
  motto: z.string().trim().max(160).optional().default('Excellence & Character'),
  campus_address: z.string().trim().min(4, 'Enter the campus address.').max(300),
  contact_email: z.string().trim().email('Enter a valid school email.'),
  phone_primary: z.string().trim().min(6, 'Enter a school phone number.').max(40),
  whatsapp_number: z.string().trim().max(40).optional().default(''),
  preset: z.enum(['unified', 'primary', 'secondary']).default('unified'),
  tier_id: z.enum(['starter', 'growth', 'prestige']).default('starter'),
  billing_cycle: z.enum(['monthly', 'annual']).default('monthly'),
  country_code: z.string().trim().max(8).optional(),
  currency_code: z.enum(['NGN', 'GHS', 'KES', 'ZAR', 'GBP', 'USD']).optional(),
  timezone: z.string().trim().max(80).optional(),
  owner_name: z.string().trim().min(2, 'Enter the school owner or administrator name.').max(120),
  owner_date_of_birth: z.string().trim().max(20).optional().default(''),
  leadership_email: z.string().trim().email('Enter a valid owner email address.'),
  owner_password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  honeypot: z.string().max(0).optional().default(''),
  turnstile_token: z.string().optional().default(''),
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

  const parsed = publicOnboardSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'VALIDATION',
          message: parsed.error.issues[0]?.message || 'Please check all required fields.',
        },
      },
      { status: 400 }
    );
  }

  const rate = await checkRateLimit({
    schoolId: 'platform',
    action: 'public_onboard_school',
    ip,
    limit: 4,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many onboarding requests. Please wait a minute and try again.',
        },
      },
      { status: 429 }
    );
  }

  const turnstileOk = await verifyTurnstileToken(parsed.data.turnstile_token, ip);
  if (!turnstileOk) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'BOT_CHECK_FAILED',
          message: 'Verification failed. Please complete the security check and try again.',
        },
      },
      { status: 400 }
    );
  }

  const detectedRegion = await detectVisitorRegionFromHeaders(
    req.headers,
    parsed.data.country_code
  );

  const result = await provisionNewSchool({
    name: parsed.data.name,
    secondary_name: parsed.data.secondary_name,
    slug: parsed.data.slug,
    motto: parsed.data.motto,
    campus_address: parsed.data.campus_address,
    contact_email: parsed.data.contact_email,
    phone_primary: parsed.data.phone_primary,
    whatsapp_number: parsed.data.whatsapp_number,
    preset: parsed.data.preset,
    tier_id: parsed.data.tier_id,
    billing_cycle: parsed.data.billing_cycle,
    country_code: parsed.data.country_code || detectedRegion.countryCode,
    currency_code: parsed.data.currency_code || detectedRegion.currency,
    timezone: parsed.data.timezone || detectedRegion.timezone,
    owner_name: parsed.data.owner_name,
    owner_date_of_birth: parsed.data.owner_date_of_birth,
    leadership_email: parsed.data.leadership_email,
    owner_password: parsed.data.owner_password,
    source: 'public_self_onboard',
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: { code: result.code, message: result.message } },
      { status: result.status }
    );
  }

  revalidatePath('/');
  revalidatePath('/super-admin');
  return NextResponse.json(
    {
      ok: true,
      data: {
        schoolId: result.schoolId,
        slug: result.slug,
        name: result.name,
        websiteUrl: result.websiteUrl,
        portalUrl: result.portalUrl,
        adminUrl: result.adminUrl,
        tierId: result.tierId,
        tierName: result.tierName,
        billingCycle: result.billingCycle,
        aiCreditsGranted: result.aiCreditsGranted,
        currencyCode: result.currencyCode,
        postTrialPriceLabel: result.postTrialPriceLabel,
      },
    },
    { status: 201 }
  );
}
