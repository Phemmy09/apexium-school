export type BirthdayPersonType = 'student' | 'staff' | 'leadership' | 'guardian';

export interface BirthdayCelebrant {
  id: string;
  personType: BirthdayPersonType;
  fullName: string;
  publicDisplayName: string;
  subtitle: string;
  monthDayLabel: string;
  daysUntil: number;
  email: string;
  phone: string;
  photoUrl: string | null;
}

export interface SchoolBirthdaysSummary {
  todayIso: string;
  todayCelebrants: BirthdayCelebrant[];
  upcomingCelebrants: BirthdayCelebrant[];
  missingDobCounts: {
    students: number;
    staff: number;
  };
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function parseMonthDay(dobIso: string | null | undefined): { month: number; day: number } | null {
  if (!dobIso || typeof dobIso !== 'string') return null;
  const match = /^\d{4}-(\d{2})-(\d{2})/.exec(dobIso.trim());
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(day) || day < 1 || day > 31) return null;
  return { month, day };
}

export function getMonthDayInTimezone(
  date: Date = new Date(),
  timezone?: string | null
): { year: number; month: number; day: number; dateIso: string } {
  let tz = timezone && timezone.trim() ? timezone.trim() : 'Africa/Lagos';
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
  } catch {
    tz = 'Africa/Lagos';
    parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
  }
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? date.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? date.getUTCMonth() + 1);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? date.getUTCDate());
  const dateIso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, dateIso };
}

/**
 * Matches month & day, gracefully celebrating Feb 29 leap-year birthdays on Feb 28 in non-leap years.
 */
export function isBirthdayOnDate(
  dobIso: string | null | undefined,
  refYear: number,
  refMonth: number,
  refDay: number
): boolean {
  const md = parseMonthDay(dobIso);
  if (!md) return false;
  if (md.month === 2 && md.day === 29 && !isLeapYear(refYear)) {
    return refMonth === 2 && refDay === 28;
  }
  return md.month === refMonth && md.day === refDay;
}

export function daysUntilNextBirthday(
  dobIso: string | null | undefined,
  refYear: number,
  refMonth: number,
  refDay: number
): number | null {
  const md = parseMonthDay(dobIso);
  if (!md) return null;

  const todayUtc = Date.UTC(refYear, refMonth - 1, refDay);
  let targetDay = md.month === 2 && md.day === 29 && !isLeapYear(refYear) ? 28 : md.day;
  let candidateUtc = Date.UTC(refYear, md.month - 1, targetDay);

  if (candidateUtc < todayUtc) {
    const nextYear = refYear + 1;
    targetDay = md.month === 2 && md.day === 29 && !isLeapYear(nextYear) ? 28 : md.day;
    candidateUtc = Date.UTC(nextYear, md.month - 1, targetDay);
  }

  return Math.round((candidateUtc - todayUtc) / 86_400_000);
}

/**
 * Privacy-safe month & day label (never exposes birth year or age publicly).
 */
export function formatBirthdayMonthDay(dobIso: string | null | undefined): string {
  const md = parseMonthDay(dobIso);
  if (!md) return '';
  return `${MONTH_NAMES[md.month - 1] ?? ''} ${md.day}`;
}

export interface BirthdayStudentInput {
  id: string;
  first_name: string;
  last_name: string;
  class_name: string;
  date_of_birth?: string | null;
  guardian_name?: string;
  guardian_date_of_birth?: string | null;
  guardian_email?: string;
  guardian_phone?: string;
  student_email?: string;
  photo_url?: string | null;
}

export interface BirthdayStaffInput {
  id: string;
  full_name: string;
  role_title: string;
  date_of_birth?: string | null;
  email?: string;
  phone?: string;
}

export interface BirthdayLeadershipInput {
  id: string;
  full_name: string;
  title: string;
  date_of_birth?: string | null;
  email?: string;
  photo_url?: string | null;
}

export interface BirthdayLeadInput {
  id: string;
  full_name: string;
  email: string;
  phone?: string;
  segment?: string;
  date_of_birth?: string | null;
}

export function computeSchoolBirthdays(input: {
  students: BirthdayStudentInput[];
  staffProfiles: BirthdayStaffInput[];
  leadershipProfiles?: BirthdayLeadershipInput[];
  crmLeads?: BirthdayLeadInput[];
  timezone?: string | null;
  now?: Date;
  windowDays?: number;
}): SchoolBirthdaysSummary {
  const { year, month, day, dateIso } = getMonthDayInTimezone(
    input.now ?? new Date(),
    input.timezone
  );
  const windowDays = input.windowDays ?? 30;
  const all: BirthdayCelebrant[] = [];
  const seenEmails = new Set<string>();
  const seenNames = new Set<string>();

  const pushIfNew = (item: BirthdayCelebrant, dobIso: string | null | undefined) => {
    const days = daysUntilNextBirthday(dobIso, year, month, day);
    if (days === null || days > windowDays) return;
    const emailKey = item.email.trim().toLowerCase();
    const nameKey = `${item.personType}:${item.fullName.trim().toLowerCase()}`;
    if (emailKey && item.personType !== 'student') {
      if (seenEmails.has(emailKey)) return;
      seenEmails.add(emailKey);
    }
    if (seenNames.has(nameKey)) return;
    seenNames.add(nameKey);
    all.push({ ...item, daysUntil: days, monthDayLabel: formatBirthdayMonthDay(dobIso) });
  };

  let missingStudents = 0;
  for (const s of input.students) {
    if (!parseMonthDay(s.date_of_birth)) {
      missingStudents += 1;
    } else {
      const fullName = `${s.first_name} ${s.last_name}`.trim();
      const lastInitial = s.last_name.trim() ? ` ${s.last_name.trim().charAt(0)}.` : '';
      pushIfNew(
        {
          id: `stu:${s.id}`,
          personType: 'student',
          fullName,
          publicDisplayName: `${s.first_name.trim()}${lastInitial}`,
          subtitle: s.class_name,
          monthDayLabel: '',
          daysUntil: 0,
          email: (s.student_email || s.guardian_email || '').trim().toLowerCase(),
          phone: (s.guardian_phone || '').trim(),
          photoUrl: s.photo_url ?? null,
        },
        s.date_of_birth
      );
    }

    if (s.guardian_name && parseMonthDay(s.guardian_date_of_birth)) {
      pushIfNew(
        {
          id: `grd:${s.id}`,
          personType: 'guardian',
          fullName: s.guardian_name.trim(),
          publicDisplayName: s.guardian_name.trim(),
          subtitle: 'Parent / Guardian',
          monthDayLabel: '',
          daysUntil: 0,
          email: (s.guardian_email || '').trim().toLowerCase(),
          phone: (s.guardian_phone || '').trim(),
          photoUrl: null,
        },
        s.guardian_date_of_birth
      );
    }
  }

  for (const l of input.leadershipProfiles ?? []) {
    if (!parseMonthDay(l.date_of_birth)) continue;
    pushIfNew(
      {
        id: `ldr:${l.id}`,
        personType: 'leadership',
        fullName: l.full_name.trim(),
        publicDisplayName: l.full_name.trim(),
        subtitle: l.title || 'School Leadership',
        monthDayLabel: '',
        daysUntil: 0,
        email: (l.email || '').trim().toLowerCase(),
        phone: '',
        photoUrl: l.photo_url ?? null,
      },
      l.date_of_birth
    );
  }

  let missingStaff = 0;
  for (const st of input.staffProfiles) {
    if (!parseMonthDay(st.date_of_birth)) {
      missingStaff += 1;
      continue;
    }
    pushIfNew(
      {
        id: `stf:${st.id}`,
        personType: 'staff',
        fullName: st.full_name.trim(),
        publicDisplayName: st.full_name.trim(),
        subtitle: st.role_title || 'Staff',
        monthDayLabel: '',
        daysUntil: 0,
        email: (st.email || '').trim().toLowerCase(),
        phone: (st.phone || '').trim(),
        photoUrl: null,
      },
      st.date_of_birth
    );
  }

  for (const lead of input.crmLeads ?? []) {
    if (!parseMonthDay(lead.date_of_birth) || !lead.full_name.trim()) continue;
    pushIfNew(
      {
        id: `lead:${lead.id}`,
        personType: 'guardian',
        fullName: lead.full_name.trim(),
        publicDisplayName: lead.full_name.trim(),
        subtitle: lead.segment === 'staff_lead' ? 'Staff Member' : 'Parent / Community',
        monthDayLabel: '',
        daysUntil: 0,
        email: lead.email.trim().toLowerCase(),
        phone: (lead.phone || '').trim(),
        photoUrl: null,
      },
      lead.date_of_birth
    );
  }

  const todayCelebrants = all.filter((c) => c.daysUntil === 0);
  const upcomingCelebrants = all
    .filter((c) => c.daysUntil > 0)
    .sort((a, b) => a.daysUntil - b.daysUntil || a.fullName.localeCompare(b.fullName));

  return {
    todayIso: dateIso,
    todayCelebrants,
    upcomingCelebrants,
    missingDobCounts: {
      students: missingStudents,
      staff: missingStaff,
    },
  };
}
