const LAGOS_TIMEZONE = 'Africa/Lagos';

export type CurrencyCode = 'NGN' | 'GHS' | 'KES' | 'ZAR' | 'GBP' | 'USD';

export const SUPPORTED_CURRENCIES: Record<
  CurrencyCode,
  { code: CurrencyCode; symbol: string; locale: string; name: string; rateFromNgn: number }
> = {
  NGN: { code: 'NGN', symbol: '₦', locale: 'en-NG', name: 'Nigerian Naira', rateFromNgn: 1 },
  GHS: { code: 'GHS', symbol: 'GH₵', locale: 'en-GH', name: 'Ghanaian Cedi', rateFromNgn: 0.0095 },
  KES: { code: 'KES', symbol: 'KSh', locale: 'en-KE', name: 'Kenyan Shilling', rateFromNgn: 0.088 },
  ZAR: { code: 'ZAR', symbol: 'R', locale: 'en-ZA', name: 'South African Rand', rateFromNgn: 0.012 },
  GBP: { code: 'GBP', symbol: '£', locale: 'en-GB', name: 'British Pound', rateFromNgn: 0.00054 },
  USD: { code: 'USD', symbol: '$', locale: 'en-US', name: 'US Dollar', rateFromNgn: 0.00068 },
};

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
 * Format an integer minor-unit amount in a chosen display currency.
 */
export function formatMoney(minorUnits: number, currencyCode: CurrencyCode = 'NGN'): string {
  if (currencyCode === 'NGN') return formatNaira(minorUnits);
  const spec = SUPPORTED_CURRENCIES[currencyCode] ?? SUPPORTED_CURRENCIES.NGN;
  const value = (Number.isFinite(minorUnits) ? minorUnits : 0) / 100;
  return new Intl.NumberFormat(spec.locale, {
    style: 'currency',
    currency: spec.code,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * Build a zero-cost 1-tap WhatsApp deep link for parent/staff sharing.
 */
export function buildWhatsAppUrl(phone: string, text: string): string {
  let digits = (phone || '').replace(/[^\d]/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    digits = `234${digits.slice(1)}`;
  }
  const encoded = encodeURIComponent(text);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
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
