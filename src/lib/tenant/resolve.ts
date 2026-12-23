import { cache } from 'react';
import { getPublicEnv } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getDbForSchool } from '@/lib/tenant/db';
import { isLocalPreviewMode, loadLocalPreviewTenant } from '@/lib/tenant/local-preview';
import { RESERVED_SLUGS, extractSubdomainSlug } from '@/lib/tenant/slugs';
import { getPublicAssetUrl } from '@/lib/tenant/assets';
import type { School, SchoolContext, SchoolSettings } from '@/types/database';

export { RESERVED_SLUGS, extractSubdomainSlug, getPublicAssetUrl };

interface CachedHostEntry {
  slug: string | null;
  expiresAt: number;
}

const HOST_CACHE_TTL_MS = 60_000;
const hostCache = new Map<string, CachedHostEntry>();

export function invalidateSchoolHostCache(hostOrSlug?: string): void {
  if (!hostOrSlug) {
    hostCache.clear();
    return;
  }
  const normalized = hostOrSlug.toLowerCase();
  for (const [key, entry] of hostCache.entries()) {
    if (key === normalized || entry.slug === normalized) {
      hostCache.delete(key);
    }
  }
}

/**
 * Resolve an incoming request hostname to a school slug using subdomain or verified school_domains.
 * Results are cached for 60 seconds per CLAUDE.md Section 5.1.
 */
export async function resolveSlugForHost(hostname: string): Promise<string | null> {
  const normalizedHost = (hostname.split(':')[0] ?? '').toLowerCase();
  if (!normalizedHost) return null;

  const cached = hostCache.get(normalizedHost);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.slug;
  }

  const env = getPublicEnv();
  const subSlug = extractSubdomainSlug(hostname, env.NEXT_PUBLIC_PLATFORM_DOMAIN);
  if (subSlug) {
    hostCache.set(normalizedHost, { slug: subSlug, expiresAt: Date.now() + HOST_CACHE_TTL_MS });
    return subSlug;
  }

  // Custom domain lookup via RLS-safe public school_domains read
  try {
    const supabase = await createSupabaseServerClient();
    const { data: domainRow } = await supabase
      .from('school_domains')
      .select('school_id, schools!inner(slug)')
      .eq('domain', normalizedHost)
      .not('verified_at', 'is', null)
      .maybeSingle();

    const joinedSchool = domainRow?.schools as unknown as { slug?: string } | null;
    const resolvedSlug = joinedSchool?.slug ?? null;
    hostCache.set(normalizedHost, {
      slug: resolvedSlug,
      expiresAt: Date.now() + HOST_CACHE_TTL_MS,
    });
    return resolvedSlug;
  } catch {
    return null;
  }
}

/**
 * Per-request cached school + settings loader. Never falls back to another school.
 */
export const getCurrentSchool = cache(async (slug: string): Promise<SchoolContext | null> => {
  if (!slug || RESERVED_SLUGS.has(slug)) {
    return null;
  }

  if (isLocalPreviewMode()) {
    const preview = loadLocalPreviewTenant(slug);
    return preview ? preview.context : null;
  }

  const supabase = await createSupabaseServerClient();
  const { data: schoolData, error: schoolError } = await supabase
    .from('schools')
    .select('id, name, secondary_name, slug, status, plan_id, trial_ends_at, renews_on, timezone, created_at, updated_at')
    .eq('slug', slug)
    .maybeSingle();

  if (schoolError || !schoolData) {
    return null;
  }

  const school = schoolData as School;
  const { client } = await getDbForSchool(school.id);
  const { data: settingsData, error: settingsError } = await client
    .from('school_settings')
    .select(
      'id, school_id, logo_path, stamp_path, principal_signature_path, colors, tagline, motto, vision, mission, campus_address, same_campus_note, contact_email, leadership_email, phone_primary, whatsapp_number, social_links, school_code, paystack_subaccount_code, monnify_subaccount_code, bank_account_number, bank_name, bank_payment_instructions, privacy_notice, ca1_max, ca2_max, exam_max, use_result_pins, ai_token_balance, portal_toggles, feature_flags'
    )
    .eq('school_id', school.id)
    .maybeSingle();

  if (settingsError || !settingsData) {
    return null;
  }

  return {
    school,
    settings: settingsData as SchoolSettings,
  };
});
