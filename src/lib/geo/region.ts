import type { BillingCycle, PaidTierId } from '@/lib/billing/pricing';
import { SUPPORTED_CURRENCIES, type CurrencyCode } from '@/lib/format';

export type RegionProfileId = 'NG' | 'GH' | 'KE' | 'ZA' | 'GB' | 'US' | 'INTL';

export interface RegionalPresetCopy {
  unified: { title: string; desc: string };
  primary: { title: string; desc: string };
  secondary: { title: string; desc: string };
}

export interface RegionalTierPrice {
  monthly: number;
  annual: number;
}

export interface VisitorRegionProfile {
  profileId: RegionProfileId;
  countryCode: string;
  countryName: string;
  city: string | null;
  currency: CurrencyCode;
  currencySymbol: string;
  timezone: string;
  complianceLabel: string;
  privacyNotice: string;
  examBoardsSummary: string;
  paymentRailSummary: string;
  placeholders: {
    schoolName: string;
    collegeName: string;
    campusAddress: string;
    phone: string;
    ownerName: string;
  };
  presets: RegionalPresetCopy;
  tierPrices: Record<PaidTierId, RegionalTierPrice>;
  detectedVia?: 'override' | 'geo_header' | 'ip_lookup' | 'fallback';
}

export const SELECTABLE_REGIONS: Array<{
  profileId: RegionProfileId;
  countryCode: string;
  label: string;
  flag: string;
  currency: CurrencyCode;
}> = [
  { profileId: 'NG', countryCode: 'NG', label: 'Nigeria', flag: 'NG', currency: 'NGN' },
  { profileId: 'GH', countryCode: 'GH', label: 'Ghana', flag: 'GH', currency: 'GHS' },
  { profileId: 'KE', countryCode: 'KE', label: 'Kenya', flag: 'KE', currency: 'KES' },
  { profileId: 'ZA', countryCode: 'ZA', label: 'South Africa', flag: 'ZA', currency: 'ZAR' },
  { profileId: 'GB', countryCode: 'GB', label: 'United Kingdom', flag: 'GB', currency: 'GBP' },
  { profileId: 'US', countryCode: 'US', label: 'United States', flag: 'US', currency: 'USD' },
  { profileId: 'INTL', countryCode: 'ZZ', label: 'International (USD)', flag: 'INTL', currency: 'USD' },
];

export const REGION_PROFILES: Record<RegionProfileId, VisitorRegionProfile> = {
  NG: {
    profileId: 'NG',
    countryCode: 'NG',
    countryName: 'Nigeria',
    city: null,
    currency: 'NGN',
    currencySymbol: '₦',
    timezone: 'Africa/Lagos',
    complianceLabel: 'NDPA-Compliant (Nigeria)',
    privacyNotice:
      'We process applicant, parent, student, and staff records solely for school administration and communication in compliance with the Nigeria Data Protection Act (NDPA).',
    examBoardsSummary: 'Common Entrance, BECE, WAEC, NECO & UTME',
    paymentRailSummary: 'Paystack card, bank transfer, USSD & dedicated virtual accounts',
    placeholders: {
      schoolName: 'e.g., Royal Crest Montessori Academy',
      collegeName: 'e.g., Royal Crest College',
      campusAddress: 'Street address, Ikeja, Lagos',
      phone: '08012345678',
      ownerName: 'e.g., Mrs. Adeola Ogunleye',
    },
    presets: {
      unified: {
        title: 'Unified Campus (Montessori + Primary + College)',
        desc: 'Creche through S.S III with all 3 academic sections, classes, subjects, and fee templates.',
      },
      primary: {
        title: 'Nursery & Primary School',
        desc: 'Creche through Basic 6 with phonics, numeracy, and Common Entrance readiness.',
      },
      secondary: {
        title: 'Secondary College (JSS1–SS3)',
        desc: 'Junior and Senior Secondary with BECE, WAEC, NECO, and CBT exam setup.',
      },
    },
    tierPrices: {
      starter: { monthly: 5000, annual: 50000 },
      growth: { monthly: 20000, annual: 200000 },
      prestige: { monthly: 50000, annual: 500000 },
    },
  },
  GH: {
    profileId: 'GH',
    countryCode: 'GH',
    countryName: 'Ghana',
    city: null,
    currency: 'GHS',
    currencySymbol: 'GH₵',
    timezone: 'Africa/Accra',
    complianceLabel: 'Ghana Data Protection Act Ready',
    privacyNotice:
      'We process student, parent, and staff records solely for school administration and communication in compliance with the Ghana Data Protection Act (Act 843).',
    examBoardsSummary: 'BECE & WASSCE',
    paymentRailSummary: 'Card, Mobile Money & bank payments',
    placeholders: {
      schoolName: 'e.g., Golden Star Montessori School',
      collegeName: 'e.g., Golden Star High School',
      campusAddress: 'East Legon, Accra',
      phone: '+233 24 123 4567',
      ownerName: 'e.g., Mrs. Akosua Mensah',
    },
    presets: {
      unified: {
        title: 'Unified Campus (KG + Primary + JHS/SHS)',
        desc: 'Creche and KG through SHS with all sections, classes, subjects, and termly fee templates.',
      },
      primary: {
        title: 'Creche, KG & Primary School',
        desc: 'Early childhood through Primary 6 with phonics, numeracy, and foundational literacy.',
      },
      secondary: {
        title: 'Junior & Senior High School (JHS–SHS)',
        desc: 'Full JHS and SHS setup prepared for BECE, WASSCE, and timed CBT assessments.',
      },
    },
    tierPrices: {
      starter: { monthly: 60, annual: 600 },
      growth: { monthly: 220, annual: 2200 },
      prestige: { monthly: 550, annual: 5500 },
    },
  },
  KE: {
    profileId: 'KE',
    countryCode: 'KE',
    countryName: 'Kenya',
    city: null,
    currency: 'KES',
    currencySymbol: 'KSh',
    timezone: 'Africa/Nairobi',
    complianceLabel: 'Kenya ODPC Data Protection Ready',
    privacyNotice:
      'We process learner, guardian, and staff records solely for school administration and communication in compliance with the Kenya Data Protection Act (ODPC).',
    examBoardsSummary: 'CBC, KPSEA, KCSE & IGCSE',
    paymentRailSummary: 'Card, Mobile Money & bank fee payments',
    placeholders: {
      schoolName: 'e.g., Savannah Heights Academy',
      collegeName: 'e.g., Savannah Heights Senior School',
      campusAddress: 'Westlands, Nairobi',
      phone: '+254 712 345 678',
      ownerName: 'e.g., Mr. David Mwangi',
    },
    presets: {
      unified: {
        title: 'Unified Campus (PP1–2 + Primary + Secondary)',
        desc: 'Early years, CBC primary, and junior/senior school pathways on one unified campus.',
      },
      primary: {
        title: 'Pre-Primary & Primary School (PP1–Grade 6)',
        desc: 'Competency-based foundation preparing learners for KPSEA and junior school.',
      },
      secondary: {
        title: 'Junior & Senior School (Secondary)',
        desc: 'Structured secondary setup ready for CBC, KCSE, IGCSE, and online CBT exams.',
      },
    },
    tierPrices: {
      starter: { monthly: 650, annual: 6500 },
      growth: { monthly: 2500, annual: 25000 },
      prestige: { monthly: 6000, annual: 60000 },
    },
  },
  ZA: {
    profileId: 'ZA',
    countryCode: 'ZA',
    countryName: 'South Africa',
    city: null,
    currency: 'ZAR',
    currencySymbol: 'R',
    timezone: 'Africa/Johannesburg',
    complianceLabel: 'POPIA-Compliant (South Africa)',
    privacyNotice:
      'We process learner, parent, and staff records solely for school administration and communication in compliance with the Protection of Personal Information Act (POPIA).',
    examBoardsSummary: 'CAPS, IEB & NSC Matric',
    paymentRailSummary: 'Instant EFT & card fee payments',
    placeholders: {
      schoolName: 'e.g., Beacon Hill Preparatory',
      collegeName: 'e.g., Beacon Hill College',
      campusAddress: 'Sandton, Johannesburg',
      phone: '+27 82 123 4567',
      ownerName: 'e.g., Ms. Thandi Ndlovu',
    },
    presets: {
      unified: {
        title: 'Combined School (Grade R–Grade 12)',
        desc: 'Pre-primary, preparatory, and high school sections with integrated fee and report templates.',
      },
      primary: {
        title: 'Pre-Primary & Primary School (Grade R–7)',
        desc: 'Foundation and intermediate phases supporting CAPS literacy, numeracy, and assessments.',
      },
      secondary: {
        title: 'High School (Grade 8–Grade 12)',
        desc: 'Senior and FET phase setup ready for CAPS, IEB, NSC Matric, and digital testing.',
      },
    },
    tierPrices: {
      starter: { monthly: 95, annual: 950 },
      growth: { monthly: 350, annual: 3500 },
      prestige: { monthly: 850, annual: 8500 },
    },
  },
  GB: {
    profileId: 'GB',
    countryCode: 'GB',
    countryName: 'United Kingdom',
    city: null,
    currency: 'GBP',
    currencySymbol: '£',
    timezone: 'Europe/London',
    complianceLabel: 'UK GDPR & DfE Ready',
    privacyNotice:
      'We process pupil, parent, and staff personal data solely for educational administration and safeguarding in compliance with UK GDPR and the Data Protection Act 2018.',
    examBoardsSummary: 'EYFS, GCSE, IGCSE & A-Levels',
    paymentRailSummary: 'Card & online tuition checkout',
    placeholders: {
      schoolName: 'e.g., Oakwood House Preparatory',
      collegeName: 'e.g., Oakwood House College',
      campusAddress: 'High Street, London',
      phone: '+44 7700 900123',
      ownerName: 'e.g., Dr. Eleanor Bennett',
    },
    presets: {
      unified: {
        title: 'All-Through School (EYFS + Primary + Secondary)',
        desc: 'Early years, Key Stages 1–2, and Secondary/Sixth Form managed in one isolated portal.',
      },
      primary: {
        title: 'Nursery & Primary School (EYFS, KS1–KS2)',
        desc: 'Structured EYFS and primary phases with attendance, parent updates, and progress reports.',
      },
      secondary: {
        title: 'Secondary School & Sixth Form (KS3–KS5)',
        desc: 'Subject pathways, mock exams, GCSE/IGCSE/A-Level tracking, and online CBT testing.',
      },
    },
    tierPrices: {
      starter: { monthly: 9, annual: 90 },
      growth: { monthly: 29, annual: 290 },
      prestige: { monthly: 69, annual: 690 },
    },
  },
  US: {
    profileId: 'US',
    countryCode: 'US',
    countryName: 'United States',
    city: null,
    currency: 'USD',
    currencySymbol: '$',
    timezone: 'America/New_York',
    complianceLabel: 'FERPA & COPPA Student Privacy Ready',
    privacyNotice:
      'We process student, parent, and faculty records solely for school administration and communication with strict tenant isolation aligned to FERPA and COPPA privacy standards.',
    examBoardsSummary: 'Common Core, AP & SAT',
    paymentRailSummary: 'Card & online tuition checkout',
    placeholders: {
      schoolName: 'e.g., Crestview Montessori Academy',
      collegeName: 'e.g., Crestview Prep High School',
      campusAddress: 'Main Street, Austin, TX',
      phone: '+1 (555) 123-4567',
      ownerName: 'e.g., Ms. Hannah Carter',
    },
    presets: {
      unified: {
        title: 'Unified K–12 School (Pre-K, Elementary & High)',
        desc: 'Complete Pre-K through Grade 12 admissions, attendance, grading, and tuition management.',
      },
      primary: {
        title: 'Preschool & Elementary (Pre-K–Grade 5)',
        desc: 'Early childhood and elementary grades with parent portals, pickup PINs, and report cards.',
      },
      secondary: {
        title: 'Middle & High School (Grades 6–12)',
        desc: 'Departmentalized middle and high school with CBT assessments, AP/SAT prep, and transcripts.',
      },
    },
    tierPrices: {
      starter: { monthly: 12, annual: 120 },
      growth: { monthly: 39, annual: 390 },
      prestige: { monthly: 89, annual: 890 },
    },
  },
  INTL: {
    profileId: 'INTL',
    countryCode: 'ZZ',
    countryName: 'International',
    city: null,
    currency: 'USD',
    currencySymbol: '$',
    timezone: 'UTC',
    complianceLabel: 'GDPR-Grade Student Data Protection',
    privacyNotice:
      'We process student, parent, and staff records solely for school administration and communication with strict multi-tenant data isolation aligned to international privacy standards.',
    examBoardsSummary: 'Cambridge IGCSE, IB & National Curricula',
    paymentRailSummary: 'Card & online tuition checkout',
    placeholders: {
      schoolName: 'e.g., Horizon International School',
      collegeName: 'e.g., Horizon International College',
      campusAddress: 'Campus Avenue, Your City',
      phone: '+1 555 123 4567',
      ownerName: 'e.g., Dr. Maya Patel',
    },
    presets: {
      unified: {
        title: 'Unified Campus (Early Years + Primary + Secondary)',
        desc: 'All academic divisions on one campus with admissions, grading, attendance, and tuition tools.',
      },
      primary: {
        title: 'Early Years & Primary School',
        desc: 'Foundational early childhood and primary education with parent portal and progress reports.',
      },
      secondary: {
        title: 'Secondary School / High School',
        desc: 'Secondary divisions built for IGCSE, IB, national exams, and timed online CBT testing.',
      },
    },
    tierPrices: {
      starter: { monthly: 12, annual: 120 },
      growth: { monthly: 39, annual: 390 },
      prestige: { monthly: 89, annual: 890 },
    },
  },
};

const COUNTRY_TO_PROFILE: Record<string, RegionProfileId> = {
  NG: 'NG',
  GH: 'GH',
  KE: 'KE',
  ZA: 'ZA',
  GB: 'GB',
  UK: 'GB',
  IE: 'GB',
  US: 'US',
  CA: 'US',
};

export function resolveCountryName(countryCode: string, fallback = 'International'): string {
  const code = countryCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === 'ZZ' || code === 'XX') return fallback;
  try {
    const dn = new Intl.DisplayNames(['en'], { type: 'region' });
    return dn.of(code) || fallback;
  } catch {
    return fallback;
  }
}

export function isValidTimezone(tz?: string | null): tz is string {
  if (!tz || typeof tz !== 'string') return false;
  const trimmed = tz.trim();
  if (!trimmed || trimmed.length > 80) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function getRegionProfileByCountry(
  countryCode?: string | null,
  opts?: {
    city?: string | null;
    timezone?: string | null;
    detectedVia?: VisitorRegionProfile['detectedVia'];
  }
): VisitorRegionProfile {
  const raw = (countryCode || '').trim().toUpperCase();
  const profileId: RegionProfileId =
    raw === 'INTL' ? 'INTL' : (COUNTRY_TO_PROFILE[raw] ?? (raw && /^[A-Z]{2}$/.test(raw) ? 'INTL' : 'NG'));

  const base = REGION_PROFILES[profileId];
  const normalizedCode =
    /^[A-Z]{2}$/.test(raw) && raw !== 'ZZ' && raw !== 'XX'
      ? raw === 'UK'
        ? 'GB'
        : raw
      : base.countryCode;

  const countryName =
    profileId === 'INTL' && normalizedCode !== 'ZZ'
      ? resolveCountryName(normalizedCode, base.countryName)
      : normalizedCode !== base.countryCode && normalizedCode !== 'ZZ'
        ? resolveCountryName(normalizedCode, base.countryName)
        : base.countryName;

  const timezone = isValidTimezone(opts?.timezone) ? opts.timezone.trim() : base.timezone;
  const city = opts?.city && opts.city.trim() ? opts.city.trim() : null;

  return {
    ...base,
    countryCode: normalizedCode,
    countryName,
    city,
    timezone,
    ...(opts?.detectedVia ? { detectedVia: opts.detectedVia } : {}),
  };
}

export function inferCountryFromTimezone(tz?: string | null): string | null {
  if (!tz) return null;
  const t = tz.trim();
  if (t === 'Africa/Lagos') return 'NG';
  if (t === 'Africa/Accra') return 'GH';
  if (t === 'Africa/Nairobi') return 'KE';
  if (t === 'Africa/Johannesburg') return 'ZA';
  if (t === 'Europe/London' || t === 'Europe/Dublin') return 'GB';
  if (t.startsWith('America/')) return 'US';
  return null;
}

export function formatRegionalAmount(amount: number, currency: CurrencyCode): string {
  const spec = SUPPORTED_CURRENCIES[currency] ?? SUPPORTED_CURRENCIES.NGN;
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${spec.symbol}${safe.toLocaleString(undefined, {
    maximumFractionDigits: Number.isInteger(safe) ? 0 : 2,
  })}`;
}

export function formatRegionalTierPrice(
  profile: VisitorRegionProfile,
  tierId: PaidTierId,
  cycle: BillingCycle
): string {
  const price = profile.tierPrices[tierId][cycle];
  return formatRegionalAmount(price, profile.currency);
}
