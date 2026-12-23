export const TRIAL_DAYS = 90;
export const BASE_MONTHLY_NAIRA = 5000;

export type PlanTierId = 'starter' | 'growth' | 'prestige' | 'custom';
export type PaidTierId = 'starter' | 'growth' | 'prestige';
export type BillingCycle = 'monthly' | 'annual';
export type AiCreditPackId = 'standard' | 'growth' | 'enterprise';

export interface SubscriptionTierSpec {
  id: PlanTierId;
  name: string;
  tagline: string;
  badge: string;
  popular?: boolean;
  monthlyNaira: number | null;
  annualNaira: number | null; // 10 months price (2 months free!)
  maxStudents: number | null;
  maxTeachers: number | null;
  maxCampuses: number | null;
  aiCredits: number | null;
  aiPackCompat: AiCreditPackId;
  highlights: string[];
}

export const SUBSCRIPTION_TIERS: Record<PlanTierId, SubscriptionTierSpec> = {
  starter: {
    id: 'starter',
    name: 'Starter',
    tagline: 'Everything small & new schools need to go digital fast.',
    badge: 'For Small Schools',
    monthlyNaira: 5000,
    annualNaira: 50000,
    maxStudents: 100,
    maxTeachers: 10,
    maxCampuses: 1,
    aiCredits: 500,
    aiPackCompat: 'standard',
    highlights: [
      'Up to 100 students & 10 staff (1 campus)',
      '500 Agentic AI credits / month',
      'Branded school website (/s/slug) + installable PWA',
      'Online admissions + instant reference code emails',
      'Result checker, report cards & basic CBT exams',
      'Printed QR attendance posters & 1-tap roll call',
      'Fee structures, Paystack online fees & stamped receipts',
      'Email & WhatsApp support',
    ],
  },
  growth: {
    id: 'growth',
    name: 'Growth',
    tagline: 'Built for growing Nursery, Primary & Secondary schools.',
    badge: 'Most Popular',
    popular: true,
    monthlyNaira: 20000,
    annualNaira: 200000,
    maxStudents: 500,
    maxTeachers: 40,
    maxCampuses: 2,
    aiCredits: 5000,
    aiPackCompat: 'growth',
    highlights: [
      'Up to 500 students & 40 staff (up to 2 campuses)',
      '5,000 Agentic AI credits / month',
      'Everything in Starter, plus:',
      '45s rotating Gate Kiosk, GPS geofence & 1-phone lock',
      'Gate Student ID camera scanner & parent arrival emails',
      'Broadsheet master sheet + psychomotor/affective reports',
      'Dedicated student bank accounts (DVA) & auto fee reminders',
      'Campus tour booking, offer letter PDFs & segmented CRM',
      'Priority WhatsApp support & training guide',
    ],
  },
  prestige: {
    id: 'prestige',
    name: 'Prestige',
    tagline: 'For elite academies & multi-branch institutions.',
    badge: 'Large Academies',
    monthlyNaira: 50000,
    annualNaira: 500000,
    maxStudents: 2000,
    maxTeachers: 150,
    maxCampuses: 5,
    aiCredits: 20000,
    aiPackCompat: 'enterprise',
    highlights: [
      'Up to 2,000 students & 150 staff (up to 5 campuses)',
      '20,000 Agentic AI credits / month',
      'Everything in Growth, plus:',
      'Custom domain (yourschool.edu.ng) & full white-label',
      'Authorized Pick-Up 6-digit PINs & school bus transit alerts',
      'Unlimited targeted CRM email campaigns & CSV exports',
      'Full bursary ledger: expenses, requisitions & inventory',
      'Offline-first bursary sync & audit trail logs',
      'Dedicated account manager & CSV data migration',
    ],
  },
  custom: {
    id: 'custom',
    name: 'Custom Build',
    tagline: 'Tailored ERP, mobile apps & SLAs for school groups.',
    badge: 'School Groups & Chains',
    monthlyNaira: null,
    annualNaira: null,
    maxStudents: null,
    maxTeachers: null,
    maxCampuses: null,
    aiCredits: null,
    aiPackCompat: 'enterprise',
    highlights: [
      'Unlimited students, staff & multi-campus HQ dashboard',
      'Custom / pooled Agentic AI & dedicated AI tutor',
      'Branded iOS & Android apps on Play Store / App Store',
      'Biometric / RFID hardware & custom payment gateways',
      'Multi-currency billing (NGN / USD / GBP) & payroll',
      'Custom grading engines (British / IB / American / WAEC)',
      'Dedicated engineer, uptime SLA & on-site staff training',
    ],
  },
};

export const ORDERED_TIER_IDS: PlanTierId[] = ['starter', 'growth', 'prestige', 'custom'];

export function recommendTierForUsage(params: {
  studentCount: number;
  teacherCount: number;
  campusCount: number;
}): PaidTierId {
  if (params.studentCount > 500 || params.teacherCount > 40 || params.campusCount > 2) {
    return 'prestige';
  }
  if (params.studentCount > 100 || params.teacherCount > 10 || params.campusCount > 1) {
    return 'growth';
  }
  return 'starter';
}

export function getTierQuote(
  tierId: PaidTierId,
  cycle: BillingCycle = 'monthly'
): {
  tier: SubscriptionTierSpec;
  tierId: PaidTierId;
  cycle: BillingCycle;
  amountNaira: number;
  amountKobo: number;
  aiCredits: number;
  durationDays: number;
} {
  const tier = SUBSCRIPTION_TIERS[tierId];
  const amountNaira =
    cycle === 'annual' ? (tier.annualNaira ?? 50000) : (tier.monthlyNaira ?? 5000);
  const aiCredits =
    cycle === 'annual' ? (tier.aiCredits ?? 500) * 12 : (tier.aiCredits ?? 500);
  return {
    tier,
    tierId,
    cycle,
    amountNaira,
    amountKobo: amountNaira * 100,
    aiCredits,
    durationDays: cycle === 'annual' ? 365 : 30,
  };
}

export function extractSavedBillingPlan(portalToggles: unknown): {
  tierId: PaidTierId;
  cycle: BillingCycle;
} {
  if (!portalToggles || typeof portalToggles !== 'object') {
    return { tierId: 'starter', cycle: 'monthly' };
  }
  const raw = (portalToggles as Record<string, unknown>).billing_plan;
  if (!raw || typeof raw !== 'object') {
    return { tierId: 'starter', cycle: 'monthly' };
  }
  const plan = raw as Record<string, unknown>;
  const tierId: PaidTierId =
    plan.tierId === 'growth' || plan.tierId === 'prestige' || plan.tierId === 'starter'
      ? plan.tierId
      : 'starter';
  const cycle: BillingCycle = plan.cycle === 'annual' ? 'annual' : 'monthly';
  return { tierId, cycle };
}

export function resolveEffectiveTier(params: {
  portalToggles: unknown;
  studentCount: number;
  teacherCount: number;
  campusCount: number;
}): { tierId: PaidTierId; cycle: BillingCycle } {
  const saved = extractSavedBillingPlan(params.portalToggles);
  const recommended = recommendTierForUsage(params);
  const rank: Record<PaidTierId, number> = { starter: 1, growth: 2, prestige: 3 };
  return {
    tierId: rank[saved.tierId] >= rank[recommended] ? saved.tierId : recommended,
    cycle: saved.cycle,
  };
}

export function isWhiteLabelTier(portalToggles: unknown): boolean {
  return extractSavedBillingPlan(portalToggles).tierId === 'prestige';
}

export type SupportedCurrencyCode = 'NGN' | 'GHS' | 'KES' | 'ZAR' | 'GBP' | 'USD';

export function extractSavedRegionCurrency(portalToggles: unknown): {
  countryCode: string;
  countryName: string;
  currencyCode: SupportedCurrencyCode;
  timezone: string;
} {
  const fallback: {
    countryCode: string;
    countryName: string;
    currencyCode: SupportedCurrencyCode;
    timezone: string;
  } = {
    countryCode: 'NG',
    countryName: 'Nigeria',
    currencyCode: 'NGN',
    timezone: 'Africa/Lagos',
  };
  if (!portalToggles || typeof portalToggles !== 'object') return fallback;
  const obj = portalToggles as Record<string, unknown>;
  const rawRegion = obj.region;
  const allowedCurrencies = new Set<SupportedCurrencyCode>(['NGN', 'GHS', 'KES', 'ZAR', 'GBP', 'USD']);
  if (rawRegion && typeof rawRegion === 'object') {
    const r = rawRegion as Record<string, unknown>;
    const cc = typeof r.currencyCode === 'string' && allowedCurrencies.has(r.currencyCode as SupportedCurrencyCode)
      ? (r.currencyCode as SupportedCurrencyCode)
      : 'NGN';
    return {
      countryCode: typeof r.countryCode === 'string' && r.countryCode.trim() ? r.countryCode.trim().toUpperCase() : 'NG',
      countryName: typeof r.countryName === 'string' && r.countryName.trim() ? r.countryName.trim() : 'Nigeria',
      currencyCode: cc,
      timezone: typeof r.timezone === 'string' && r.timezone.trim() ? r.timezone.trim() : 'Africa/Lagos',
    };
  }
  const legacyCurrency = obj.currency_code;
  if (typeof legacyCurrency === 'string' && allowedCurrencies.has(legacyCurrency as SupportedCurrencyCode)) {
    return { ...fallback, currencyCode: legacyCurrency as SupportedCurrencyCode };
  }
  return fallback;
}

export type BillingPhase =
  | 'trial_active'
  | 'trial_expired'
  | 'active_paid'
  | 'renewal_due'
  | 'suspended';

export function getTrialBillingState(school: {
  status: string;
  trial_ends_at: string | null;
  renews_on: string | null;
}): { phase: BillingPhase; daysLeft: number; isLocked: boolean } {
  const now = Date.now();
  const dayMs = 86_400_000;

  if (school.status === 'suspended' || school.status === 'cancelled') {
    return { phase: 'suspended', daysLeft: 0, isLocked: true };
  }

  if (school.status === 'trial') {
    if (!school.trial_ends_at) {
      return { phase: 'trial_active', daysLeft: TRIAL_DAYS, isLocked: false };
    }
    const endMs = Date.parse(school.trial_ends_at);
    const diffDays = Math.ceil((endMs - now) / dayMs);
    if (diffDays <= 0) {
      return { phase: 'trial_expired', daysLeft: 0, isLocked: true };
    }
    return { phase: 'trial_active', daysLeft: diffDays, isLocked: false };
  }

  if (school.renews_on) {
    const renewMs = Date.parse(school.renews_on);
    const diffDays = Math.ceil((renewMs - now) / dayMs);
    if (diffDays < -3) {
      return { phase: 'renewal_due', daysLeft: 0, isLocked: true };
    }
    return { phase: 'active_paid', daysLeft: Math.max(0, diffDays), isLocked: false };
  }

  return { phase: 'active_paid', daysLeft: 30, isLocked: false };
}
