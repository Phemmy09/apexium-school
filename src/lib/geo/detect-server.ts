import 'server-only';
import {
  getRegionProfileByCountry,
  inferCountryFromTimezone,
  isValidTimezone,
  type VisitorRegionProfile,
} from '@/lib/geo/region';

interface IpLookupCacheEntry {
  countryCode: string;
  city: string | null;
  timezone: string | null;
  expiresAt: number;
}

const IP_CACHE = new Map<string, IpLookupCacheEntry>();
const IP_CACHE_TTL_MS = 3_600_000;

function isPrivateOrLocalIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  if (!clean) return true;
  if (clean === '::1' || clean === 'localhost' || clean.startsWith('127.')) return true;
  if (clean.startsWith('10.') || clean.startsWith('192.168.')) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(clean)) return true;
  if (clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) return true;
  return false;
}

function safeDecodeCity(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    return decodeURIComponent(raw).trim() || null;
  } catch {
    return raw.trim() || null;
  }
}

function parseAcceptLanguageCountry(header?: string | null): string | null {
  if (!header) return null;
  const parts = header.split(',');
  for (const part of parts) {
    const tag = part.split(';')[0]?.trim() || '';
    const match = /^[a-z]{2,3}-([A-Za-z]{2})$/.exec(tag);
    if (match?.[1]) {
      return match[1].toUpperCase();
    }
  }
  return null;
}

async function lookupPublicIp(ip: string): Promise<IpLookupCacheEntry | null> {
  const cached = IP_CACHE.get(ip);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(1500),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      success?: boolean;
      country_code?: string;
      city?: string;
      timezone?: { id?: string };
    };
    if (!json.success || !json.country_code) return null;
    const entry: IpLookupCacheEntry = {
      countryCode: json.country_code.toUpperCase(),
      city: typeof json.city === 'string' && json.city.trim() ? json.city.trim() : null,
      timezone: isValidTimezone(json.timezone?.id) ? json.timezone.id : null,
      expiresAt: Date.now() + IP_CACHE_TTL_MS,
    };
    if (IP_CACHE.size > 500) {
      IP_CACHE.clear();
    }
    IP_CACHE.set(ip, entry);
    return entry;
  } catch {
    return null;
  }
}

export async function detectVisitorRegionFromHeaders(
  hdrs: Headers,
  overrideCountry?: string | null
): Promise<VisitorRegionProfile> {
  const cleanOverride = (overrideCountry || '').trim().toUpperCase();
  if (
    cleanOverride &&
    (cleanOverride === 'INTL' || /^[A-Z]{2}$/.test(cleanOverride))
  ) {
    return getRegionProfileByCountry(cleanOverride, { detectedVia: 'override' });
  }

  const headerCountry =
    hdrs.get('x-vercel-ip-country') ||
    hdrs.get('cf-ipcountry') ||
    hdrs.get('x-country-code') ||
    '';
  const normalizedHeaderCountry = headerCountry.trim().toUpperCase();
  const headerCity = safeDecodeCity(hdrs.get('x-vercel-ip-city'));
  const headerTz = hdrs.get('x-vercel-ip-timezone');

  if (
    normalizedHeaderCountry &&
    normalizedHeaderCountry !== 'XX' &&
    normalizedHeaderCountry !== 'T1' &&
    /^[A-Z]{2}$/.test(normalizedHeaderCountry)
  ) {
    return getRegionProfileByCountry(normalizedHeaderCountry, {
      city: headerCity,
      timezone: headerTz,
      detectedVia: 'geo_header',
    });
  }

  const forwardedIp =
    hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    hdrs.get('x-real-ip')?.trim() ||
    '';
  if (forwardedIp && !isPrivateOrLocalIp(forwardedIp)) {
    const ipMatch = await lookupPublicIp(forwardedIp);
    if (ipMatch) {
      return getRegionProfileByCountry(ipMatch.countryCode, {
        city: ipMatch.city,
        timezone: ipMatch.timezone || headerTz,
        detectedVia: 'ip_lookup',
      });
    }
  }

  const tzCountry = inferCountryFromTimezone(headerTz);
  if (tzCountry) {
    return getRegionProfileByCountry(tzCountry, {
      timezone: headerTz,
      detectedVia: 'fallback',
    });
  }

  const langCountry = parseAcceptLanguageCountry(hdrs.get('accept-language'));
  if (langCountry) {
    return getRegionProfileByCountry(langCountry, {
      timezone: headerTz,
      detectedVia: 'fallback',
    });
  }

  return getRegionProfileByCountry('NG', {
    timezone: headerTz,
    detectedVia: 'fallback',
  });
}
