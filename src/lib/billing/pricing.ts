export const TRIAL_DAYS = 90;
export const BASE_MONTHLY_NAIRA = 5000;
export const INCLUDED_STUDENTS = 100;
export const INCLUDED_TEACHERS = 10;
export const INCLUDED_CAMPUSES = 1;
export const EXTRA_STUDENT_NAIRA = 25;
export const EXTRA_TEACHER_NAIRA = 200;
export const EXTRA_CAMPUS_NAIRA = 3000;

export type AiCreditPackId = 'standard' | 'growth' | 'enterprise';

export const AI_PACKS: Record<
  AiCreditPackId,
  { id: AiCreditPackId; label: string; credits: number; monthlyNaira: number }
> = {
  standard: {
    id: 'standard',
    label: 'Standard AI (1,000 credits/mo included)',
    credits: 1000,
    monthlyNaira: 0,
  },
  growth: {
    id: 'growth',
    label: 'Growth Agentic AI (+5,000 credits/mo)',
    credits: 5000,
    monthlyNaira: 3000,
  },
  enterprise: {
    id: 'enterprise',
    label: 'Enterprise Agentic AI (+20,000 credits/mo)',
    credits: 20000,
    monthlyNaira: 10000,
  },
};

export interface SubscriptionQuote {
  baseNaira: number;
  studentCount: number;
  extraStudentsCount: number;
  extraStudentsNaira: number;
  teacherCount: number;
  extraTeachersCount: number;
  extraTeachersNaira: number;
  campusCount: number;
  extraCampusesCount: number;
  extraCampusesNaira: number;
  aiCreditPack: AiCreditPackId;
  aiPackNaira: number;
  aiCreditsIncluded: number;
  totalNaira: number;
  totalKobo: number;
}

export function calculateMonthlySubscription(params: {
  studentCount: number;
  teacherCount: number;
  campusCount: number;
  aiCreditPack?: AiCreditPackId;
}): SubscriptionQuote {
  const studentCount = Math.max(0, Math.round(params.studentCount || 0));
  const teacherCount = Math.max(0, Math.round(params.teacherCount || 0));
  const campusCount = Math.max(1, Math.round(params.campusCount || 1));
  const aiCreditPack: AiCreditPackId =
    params.aiCreditPack && params.aiCreditPack in AI_PACKS ? params.aiCreditPack : 'standard';

  const extraStudentsCount = Math.max(0, studentCount - INCLUDED_STUDENTS);
  const extraStudentsNaira = extraStudentsCount * EXTRA_STUDENT_NAIRA;

  const extraTeachersCount = Math.max(0, teacherCount - INCLUDED_TEACHERS);
  const extraTeachersNaira = extraTeachersCount * EXTRA_TEACHER_NAIRA;

  const extraCampusesCount = Math.max(0, campusCount - INCLUDED_CAMPUSES);
  const extraCampusesNaira = extraCampusesCount * EXTRA_CAMPUS_NAIRA;

  const pack = AI_PACKS[aiCreditPack];
  const aiPackNaira = pack.monthlyNaira;

  const rawTotal =
    BASE_MONTHLY_NAIRA + extraStudentsNaira + extraTeachersNaira + extraCampusesNaira + aiPackNaira;
  const totalNaira = Math.max(BASE_MONTHLY_NAIRA, rawTotal);

  return {
    baseNaira: BASE_MONTHLY_NAIRA,
    studentCount,
    extraStudentsCount,
    extraStudentsNaira,
    teacherCount,
    extraTeachersCount,
    extraTeachersNaira,
    campusCount,
    extraCampusesCount,
    extraCampusesNaira,
    aiCreditPack,
    aiPackNaira,
    aiCreditsIncluded: pack.credits,
    totalNaira,
    totalKobo: totalNaira * 100,
  };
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

  // Active school: if renews_on is set and more than 3 days past due, lock until renewed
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
