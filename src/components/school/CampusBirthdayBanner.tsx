import { computeSchoolBirthdays } from '@/lib/birthdays';
import { getDbForSchool } from '@/lib/tenant/db';
import { getPublicAssetUrl } from '@/lib/tenant/resolve';

/**
 * Refined heritage celebration strip rendered automatically on every deployed school
 * site (`/s/[slug]` and `/s/[slug]/portal`) whenever students, staff, or leadership
 * are celebrating a birthday today. Privacy-safe: never displays birth year, age,
 * phone numbers, or email addresses publicly.
 */
export async function CampusBirthdayBanner({
  schoolId,
  schoolName,
  timezone,
}: {
  schoolId: string;
  schoolName: string;
  timezone?: string | null;
}) {
  const { client } = await getDbForSchool(schoolId);

  const [stuRes, stfRes, ldrRes] = await Promise.all([
    client
      .from('students')
      .select('id, first_name, last_name, class_name, date_of_birth, photo_path')
      .eq('school_id', schoolId)
      .not('date_of_birth', 'is', null)
      .is('deleted_at', null)
      .limit(500),
    client
      .from('staff_profiles')
      .select('id, full_name, role_title, date_of_birth')
      .eq('school_id', schoolId)
      .eq('is_active', true)
      .not('date_of_birth', 'is', null)
      .is('deleted_at', null)
      .limit(200),
    client
      .from('leadership_profiles')
      .select('id, full_name, title, date_of_birth, photo_path')
      .eq('school_id', schoolId)
      .not('date_of_birth', 'is', null)
      .is('deleted_at', null)
      .limit(50),
  ]);

  const summary = computeSchoolBirthdays({
    timezone,
    students: (stuRes.data ?? []).map((s) => ({
      id: String(s.id),
      first_name: String(s.first_name ?? ''),
      last_name: String(s.last_name ?? ''),
      class_name: String(s.class_name ?? ''),
      date_of_birth: s.date_of_birth as string | null,
      photo_url: getPublicAssetUrl((s.photo_path as string | null) ?? null),
    })),
    staffProfiles: (stfRes.data ?? []).map((st) => ({
      id: String(st.id),
      full_name: String(st.full_name ?? ''),
      role_title: String(st.role_title ?? 'Staff'),
      date_of_birth: st.date_of_birth as string | null,
    })),
    leadershipProfiles: (ldrRes.data ?? []).map((l) => ({
      id: String(l.id),
      full_name: String(l.full_name ?? ''),
      title: String(l.title ?? 'School Leadership'),
      date_of_birth: l.date_of_birth as string | null,
      photo_url: getPublicAssetUrl((l.photo_path as string | null) ?? null),
    })),
    windowDays: 0,
  });

  if (summary.todayCelebrants.length === 0) return null;

  return (
    <section className="print:hidden bg-[#9E2A4B] text-white border-b border-[#C4A56A]/60">
      <div className="mx-auto max-w-6xl px-4 py-5 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[10px] uppercase tracking-[0.22em] text-[#F2E3C2]">
            Today&apos;s Birthday Celebrations at {schoolName}
          </p>
          <p className="font-serif italic text-base text-white/95">
            Warmest wishes from the entire school community
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          {summary.todayCelebrants.slice(0, 12).map((c) => (
            <div
              key={c.id}
              className="flex items-center gap-2.5 bg-white/10 border border-[#C4A56A]/50 px-3 py-2"
            >
              {c.photoUrl ? (
                <img
                  src={c.photoUrl}
                  alt={c.publicDisplayName}
                  className="h-8 w-8 object-cover border border-[#C4A56A]"
                />
              ) : (
                <div className="h-8 w-8 grid place-items-center bg-[#132238] border border-[#C4A56A] font-serif text-xs">
                  {c.publicDisplayName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="leading-tight">
                <div className="font-serif text-sm text-white">
                  Happy Birthday, {c.publicDisplayName}
                </div>
                <div className="text-[10px] uppercase tracking-[0.14em] text-[#F2E3C2]">
                  {c.subtitle}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
