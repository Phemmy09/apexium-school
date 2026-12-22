const LAGOS_TIMEZONE = 'Africa/Lagos';

/**
 * Format an integer amount in kobo as Nigerian Naira (₦).
 * All monetary amounts in the database and APIs are integers in kobo.
 */
export function formatNaira(kobo: number): string {
  const safeKobo = Number.isFinite(kobo) ? Math.trunc(kobo) : 0;
  const naira = safeKobo / 100;
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: safeKobo % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(naira);
}

/**
 * Format a UTC ISO timestamp or Date in Africa/Lagos timezone.
 */
export function formatLagosDate(input: string | Date, includeTime = false): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '';

  return new Intl.DateTimeFormat('en-NG', {
    timeZone: LAGOS_TIMEZONE,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(date);
}

/**
 * Normalize a Nigerian or international phone number to E.164 format (+234...).
 */
export function normalizeNigerianPhone(raw: string): string {
  const cleaned = raw.replace(/[\s()-]+/g, '').trim();
  if (cleaned.startsWith('+')) {
    return cleaned;
  }
  if (cleaned.startsWith('234') && cleaned.length >= 13) {
    return `+${cleaned}`;
  }
  if (cleaned.startsWith('0') && cleaned.length === 11) {
    return `+234${cleaned.slice(1)}`;
  }
  return cleaned;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}
