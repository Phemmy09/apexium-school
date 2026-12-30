import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCurrentSchool, getPublicAssetUrl } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';
import { schoolPortalProvider } from '@/lib/portal';
import { formatLagosDate } from '@/lib/format';
import { CampusBirthdayBanner } from '@/components/school/CampusBirthdayBanner';

export const revalidate = 60;

export default async function SchoolHomePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await getCurrentSchool(slug);
  if (!ctx) notFound();

  const { school, settings } = ctx;
  const basePath = `/s/${school.slug}`;
  const { client, schoolId } = await getDbForSchool(school.id);

  const [programsRes, leadersRes, noticesRes, galleryRes, sessionsRes] = await Promise.all([
    client
      .from('programs')
      .select('id, slug, title, age_or_grade_range, summary')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .limit(6),
    client
      .from('leadership_profiles')
      .select('id, full_name, title, bio, photo_path')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .limit(1),
    client
      .from('notices')
      .select('id, title, body, published_at, created_at')
      .eq('school_id', schoolId)
      .eq('status', 'published')
      .is('deleted_at', null)
      .order('pinned', { ascending: false })
      .order('published_at', { ascending: false })
      .limit(3),
    client
      .from('gallery_images')
      .select('id, title, media_type, storage_path, external_url')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('is_featured', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(8),
    client
      .from('admission_sessions')
      .select('id, name, is_open')
      .eq('school_id', schoolId)
      .eq('is_open', true)
      .is('deleted_at', null)
      .limit(1),
  ]);

  const programs = programsRes.data ?? [];
  const leadLeader = leadersRes.data?.[0] ?? null;
  const notices = noticesRes.data ?? [];
  const galleryPhotos = (galleryRes.data ?? [])
    .filter((g) => g.media_type !== 'video')
    .map((g) => ({
      id: g.id,
      title: g.title,
      url: g.external_url || getPublicAssetUrl(g.storage_path),
    }))
    .filter((g): g is { id: string; title: string; url: string } => Boolean(g.url));
  const openSession = sessionsRes.data?.[0] ?? null;

  const surfaceDark =
    settings.colors?.surfaceDark && settings.colors.surfaceDark !== '#0D1017'
      ? settings.colors.surfaceDark
      : '#132238';
  const accentClaret =
    settings.colors?.primary && settings.colors.primary !== '#C89B3C'
      ? settings.colors.primary
      : '#9E2A4B';
  const brass = '#C4A56A';

  const resultUrl = schoolPortalProvider.getResultCheckerPath(ctx);
  const cbtUrl = schoolPortalProvider.getCbtPath(ctx);
  const heroPhoto = galleryPhotos[0]?.url ?? null;
  const leaderPhotoUrl = leadLeader ? getPublicAssetUrl(leadLeader.photo_path) : null;

  return (
    <div className="bg-white text-[#1D2430]">
      <CampusBirthdayBanner
        schoolId={school.id}
        schoolName={school.name}
        timezone={school.timezone}
      />

      {/* 1. FULL-BLEED EDITORIAL HERO */}
      <section
        style={{ backgroundColor: surfaceDark }}
        className="relative min-h-[72vh] sm:min-h-[78vh] flex items-end sm:items-center overflow-hidden text-white"
      >
        {heroPhoto && (
          <img
            src={heroPhoto}
            alt={school.name}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: heroPhoto
              ? `linear-gradient(90deg, ${surfaceDark}EA 0%, ${surfaceDark}B8 48%, ${surfaceDark}55 100%)`
              : surfaceDark,
          }}
        />
        <div className="relative z-10 mx-auto w-full max-w-6xl px-4 py-20 sm:py-28">
          <div className="max-w-3xl space-y-6">
            {openSession && (
              <p
                className="text-[11px] uppercase tracking-[0.24em]"
                style={{ color: '#E6D6B8' }}
              >
                Admissions &middot; {openSession.name}
              </p>
            )}
            <h1 className="font-serif font-normal text-4xl sm:text-6xl lg:text-[64px] leading-[1.08] text-white">
              {school.name}
              {school.secondary_name && (
                <span className="block font-serif italic text-2xl sm:text-3xl mt-3 text-white/90">
                  &amp; {school.secondary_name}
                </span>
              )}
            </h1>
            {settings.motto && (
              <p
                className="font-serif italic text-xl sm:text-2xl"
                style={{ color: '#E6D6B8' }}
              >
                {settings.motto}
              </p>
            )}
            <div className="flex flex-wrap gap-4 pt-4">
              <Link
                href={`${basePath}/admissions`}
                className="bg-white px-7 py-3.5 text-[11px] uppercase tracking-[0.18em] font-semibold text-[#132238] hover:bg-[#F6F4EF] transition-colors"
              >
                Apply for Admission
              </Link>
              <Link
                href={`${basePath}/portal`}
                className="border border-white/75 px-7 py-3.5 text-[11px] uppercase tracking-[0.18em] font-semibold text-white hover:bg-white hover:text-[#132238] transition-colors"
              >
                Parent &amp; Student Portal
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. EDITORIAL WELCOME & QUIET PORTAL LINKS */}
      <section className="bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 space-y-16">
          <div className="mx-auto max-w-3xl text-center space-y-6">
            <div
              className="mx-auto h-px w-12"
              style={{ backgroundColor: accentClaret }}
            />
            <p className="font-serif text-2xl sm:text-[32px] leading-[1.4] text-[#132238]">
              {settings.vision || settings.mission || settings.tagline}
            </p>
            {(settings.same_campus_note || settings.campus_address) && (
              <p className="text-sm text-[#4F5A69] leading-relaxed max-w-2xl mx-auto">
                {settings.same_campus_note || settings.campus_address}
              </p>
            )}
          </div>

          <div className="grid border-y border-[#DDD7CC] divide-y sm:divide-y-0 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x divide-[#DDD7CC]">
            <Link
              href={`${basePath}/admissions`}
              className="block py-7 sm:px-6 first:pl-0 hover:bg-[#F6F4EF]/60 transition-colors"
            >
              <h2 className="font-serif text-xl text-[#132238]">Admissions</h2>
              <p className="mt-1.5 text-xs text-[#4F5A69] leading-relaxed">
                Register online and follow your application progress.
              </p>
            </Link>

            <Link
              href={`${basePath}/portal#fees`}
              className="block py-7 sm:px-6 hover:bg-[#F6F4EF]/60 transition-colors"
            >
              <h2 className="font-serif text-xl text-[#132238]">School Fees</h2>
              <p className="mt-1.5 text-xs text-[#4F5A69] leading-relaxed">
                Review termly schedules and settle tuition with official receipts.
              </p>
            </Link>

            {resultUrl && (
              <Link
                href={resultUrl}
                className="block py-7 sm:px-6 hover:bg-[#F6F4EF]/60 transition-colors"
              >
                <h2 className="font-serif text-xl text-[#132238]">Result Checker</h2>
                <p className="mt-1.5 text-xs text-[#4F5A69] leading-relaxed">
                  View verified termly reports and academic transcripts.
                </p>
              </Link>
            )}

            {cbtUrl && (
              <Link
                href={cbtUrl}
                className="block py-7 sm:px-6 last:pr-0 hover:bg-[#F6F4EF]/60 transition-colors"
              >
                <h2 className="font-serif text-xl text-[#132238]">Examinations</h2>
                <p className="mt-1.5 text-xs text-[#4F5A69] leading-relaxed">
                  Access scheduled assessments and learning materials.
                </p>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* 3. ACADEMIC DIVISIONS */}
      {programs.length > 0 && (
        <section className="bg-[#F6F4EF] py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-12">
              <h2 className="font-serif font-normal text-3xl sm:text-5xl text-[#132238]">
                Our School
              </h2>
              <Link
                href={`${basePath}/about`}
                className="text-[11px] uppercase tracking-[0.18em] text-[#132238] border-b border-[#132238] pb-1 hover:opacity-70 transition-opacity"
              >
                About the School
              </Link>
            </div>

            <div className="grid gap-10 md:grid-cols-3">
              {programs.map((prog, idx) => {
                const divisionPhoto = galleryPhotos[idx + 1]?.url ?? null;
                return (
                  <Link
                    key={prog.id}
                    href={`${basePath}/programs/${prog.slug}`}
                    className="group block space-y-5"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#132238]">
                      {divisionPhoto ? (
                        <img
                          src={divisionPhoto}
                          alt={prog.title}
                          className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center p-8 text-center">
                          <span
                            className="font-serif italic text-2xl"
                            style={{ color: brass }}
                          >
                            {prog.title}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="space-y-2.5">
                      {prog.age_or_grade_range && (
                        <p
                          className="text-[10px] uppercase tracking-[0.2em]"
                          style={{ color: accentClaret }}
                        >
                          {prog.age_or_grade_range}
                        </p>
                      )}
                      <h3 className="font-serif font-normal text-2xl sm:text-[26px] text-[#132238] leading-snug">
                        {prog.title}
                      </h3>
                      <p className="text-sm text-[#4F5A69] leading-relaxed line-clamp-3">
                        {prog.summary}
                      </p>
                      <span className="inline-block pt-1 text-[11px] uppercase tracking-[0.16em] text-[#132238] border-b border-[#132238]/60 group-hover:border-[#132238] pb-0.5">
                        Explore
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 4. WELCOME FROM LEADERSHIP */}
      {leadLeader && (
        <section className="bg-white py-20 sm:py-24">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 md:grid-cols-12 items-center">
            {leaderPhotoUrl && (
              <div className="md:col-span-5">
                <div className="bg-[#F6F4EF] p-3 max-w-sm mx-auto md:mx-0">
                  <img
                    src={leaderPhotoUrl}
                    alt={leadLeader.full_name}
                    className="w-full aspect-[4/5] object-cover object-top"
                  />
                </div>
              </div>
            )}
            <div className={leaderPhotoUrl ? 'md:col-span-7 space-y-6' : 'md:col-span-12 space-y-6'}>
              <div className="h-px w-10" style={{ backgroundColor: accentClaret }} />
              <h2 className="font-serif font-normal text-3xl sm:text-5xl text-[#132238] leading-tight">
                A Welcome from the {leadLeader.title}
              </h2>
              <blockquote className="text-base text-[#4F5A69] leading-[1.8] max-w-2xl">
                {leadLeader.bio}
              </blockquote>
              <div className="pt-2 space-y-0.5">
                <p className="font-serif italic text-2xl text-[#132238]">
                  {leadLeader.full_name}
                </p>
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#7A8390]">
                  {leadLeader.title}
                </p>
              </div>
              <div className="pt-2">
                <Link
                  href={`${basePath}/about`}
                  className="text-[11px] uppercase tracking-[0.18em] text-[#132238] border-b border-[#132238] pb-1 hover:opacity-70 transition-opacity"
                >
                  Read Full Profile
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 5. LIFE AT SCHOOL (PHOTOGRAPHY) */}
      {galleryPhotos.length > 0 && (
        <section style={{ backgroundColor: surfaceDark }} className="py-20 text-white">
          <div className="mx-auto max-w-6xl px-4">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
              <h2 className="font-serif font-normal text-3xl sm:text-4xl text-white">
                Life at {school.name}
              </h2>
              <Link
                href={`${basePath}/gallery`}
                className="text-[11px] uppercase tracking-[0.18em] text-[#E6D6B8] border-b border-[#E6D6B8]/70 pb-1 hover:text-white hover:border-white transition-colors"
              >
                View Gallery
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {galleryPhotos.slice(0, 4).map((photo) => (
                <Link
                  key={photo.id}
                  href={`${basePath}/gallery`}
                  className="group block aspect-[4/3] overflow-hidden bg-white/5"
                >
                  <img
                    src={photo.url}
                    alt={photo.title}
                    className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
                    loading="lazy"
                  />
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 6. NEWS & NOTICES */}
      <section className="bg-[#F6F4EF] py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-12">
            <h2 className="font-serif font-normal text-3xl sm:text-5xl text-[#132238]">
              News &amp; Notices
            </h2>
            <Link
              href={`${basePath}/notices`}
              className="text-[11px] uppercase tracking-[0.18em] text-[#132238] border-b border-[#132238] pb-1 hover:opacity-70 transition-opacity"
            >
              All Notices
            </Link>
          </div>
          {notices.length === 0 ? (
            <p className="border-t border-[#CFC8BC] pt-6 text-sm text-[#4F5A69]">
              No published notices at this time.
            </p>
          ) : (
            <div className="grid gap-10 md:grid-cols-3">
              {notices.map((n) => (
                <article key={n.id} className="border-t border-[#CFC8BC] pt-6 space-y-3">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#7A8390]">
                    {formatLagosDate(n.published_at || n.created_at)}
                  </p>
                  <h3 className="font-serif font-normal text-2xl text-[#132238] leading-snug">
                    {n.title}
                  </h3>
                  <p className="text-sm text-[#4F5A69] leading-relaxed line-clamp-4">{n.body}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 7. CLOSING ADMISSIONS INVITATION */}
      <section className="bg-white border-t border-[#DDD7CC] py-20 sm:py-24 text-center">
        <div className="mx-auto max-w-2xl px-4 space-y-5">
          <div className="mx-auto h-px w-12" style={{ backgroundColor: accentClaret }} />
          <h2 className="font-serif font-normal text-3xl sm:text-5xl text-[#132238]">
            Admissions Enquiries
          </h2>
          {openSession && (
            <p className="font-serif italic text-xl text-[#4F5A69]">{openSession.name}</p>
          )}
          <div className="flex flex-wrap justify-center gap-4 pt-4">
            <Link
              href={`${basePath}/admissions`}
              style={{ backgroundColor: surfaceDark }}
              className="px-8 py-3.5 text-[11px] uppercase tracking-[0.18em] font-semibold text-white hover:opacity-90 transition-opacity"
            >
              Apply Online
            </Link>
            <Link
              href={`${basePath}/contact`}
              className="border border-[#132238] px-8 py-3.5 text-[11px] uppercase tracking-[0.18em] font-semibold text-[#132238] hover:bg-[#132238] hover:text-white transition-colors"
            >
              Contact the Office
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
