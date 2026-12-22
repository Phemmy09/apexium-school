import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCurrentSchool, getPublicAssetUrl } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';
import { schoolPortalProvider } from '@/lib/portal';
import { formatLagosDate } from '@/lib/format';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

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
      .select('id, slug, title, age_or_grade_range, summary, class_levels')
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
      .select('id, title, body, category, pinned, published_at, created_at')
      .eq('school_id', schoolId)
      .eq('status', 'published')
      .is('deleted_at', null)
      .order('pinned', { ascending: false })
      .order('published_at', { ascending: false })
      .limit(3),
    client
      .from('gallery_images')
      .select('id, title, caption, category, media_type, storage_path, external_url')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('is_featured', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(6),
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
  const gallery = galleryRes.data ?? [];
  const openSession = sessionsRes.data?.[0] ?? null;

  const primary = settings.colors?.primary || '#C89B3C';
  const primaryLight = settings.colors?.primaryLight || '#E7C873';
  const surfaceDark = settings.colors?.surfaceDark || '#0D1017';

  const resultUrl = schoolPortalProvider.getResultCheckerPath(ctx);
  const cbtUrl = schoolPortalProvider.getCbtPath(ctx);
  const logoUrl = getPublicAssetUrl(settings.logo_path);
  const leaderPhotoUrl = leadLeader ? getPublicAssetUrl(leadLeader.photo_path) : null;

  return (
    <div>
      {/* HERO */}
      <section style={{ backgroundColor: surfaceDark }} className="text-white py-16 sm:py-20">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 space-y-5">
            {openSession && (
              <Badge variant="gold" className="bg-amber-400/15 text-amber-300 border-amber-400/40">
                Admissions Open • {openSession.name}
              </Badge>
            )}
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-bold leading-[1.08]">
              {school.name}
              {school.secondary_name && (
                <span className="block text-2xl sm:text-3xl mt-2" style={{ color: primaryLight }}>
                  &amp; {school.secondary_name}
                </span>
              )}
            </h1>
            {settings.motto && (
              <p className="font-serif text-xl italic" style={{ color: primaryLight }}>
                {settings.motto}
              </p>
            )}
            <p className="text-slate-300 max-w-xl text-base">
              {settings.mission || settings.tagline}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href={`${basePath}/admissions`}
                className="rounded-xl px-6 py-3 text-sm font-bold text-slate-950 shadow-md"
                style={{ backgroundColor: primaryLight }}
              >
                Apply Online
              </Link>
              <Link
                href={`${basePath}/portal`}
                className="rounded-xl border border-white/25 bg-white/5 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"
              >
                Student Portal &amp; School Fees
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div
              className="rounded-2xl p-5 bg-white/5 space-y-4"
              style={{ border: `1px solid ${primary}60` }}
            >
              <div className="flex items-center gap-3 pb-3 border-b border-white/10">
                {logoUrl && (
                  <img
                    src={logoUrl}
                    alt={`${school.name} crest`}
                    className="h-16 w-16 rounded-xl object-cover"
                    style={{ border: `1.5px solid ${primary}` }}
                  />
                )}
                <div>
                  <strong className="block text-base" style={{ color: primaryLight }}>
                    {school.name}
                  </strong>
                  <span className="text-xs text-slate-300">{settings.same_campus_note || settings.campus_address}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {gallery.slice(0, 4).map((item) => {
                  const imgUrl = item.external_url || getPublicAssetUrl(item.storage_path);
                  return imgUrl ? (
                    <img
                      key={item.id}
                      src={imgUrl}
                      alt={item.title}
                      className="h-32 w-full rounded-lg object-cover border border-white/15"
                    />
                  ) : null;
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* QUICK PORTAL STRIP */}
      <section className="mx-auto max-w-6xl px-4 -mt-8 relative z-10">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link href={`${basePath}/admissions`} className="rounded-2xl border border-amber-500/35 bg-white p-5 shadow-md hover:-translate-y-0.5 transition">
            <h3 className="font-bold text-slate-900">Student Admissions</h3>
            <p className="mt-1 text-xs text-slate-600">Apply online and track admission status securely.</p>
          </Link>

          <Link href={`${basePath}/portal#fees`} className="rounded-2xl border border-amber-500/35 bg-white p-5 shadow-md hover:-translate-y-0.5 transition">
            <h3 className="font-bold text-slate-900">Pay School Fees</h3>
            <p className="mt-1 text-xs text-slate-600">Pay online via Paystack or Monnify with instant receipts.</p>
          </Link>

          {resultUrl && (
            <Link href={resultUrl} className="rounded-2xl border border-amber-500/35 bg-white p-5 shadow-md hover:-translate-y-0.5 transition">
              <h3 className="font-bold text-slate-900">Result Checker</h3>
              <p className="mt-1 text-xs text-slate-600">Check end-of-term student results &amp; report cards online.</p>
            </Link>
          )}

          {cbtUrl && (
            <Link href={cbtUrl} className="rounded-2xl border border-amber-500/35 bg-white p-5 shadow-md hover:-translate-y-0.5 transition">
              <h3 className="font-bold text-slate-900">CBT Exams &amp; Tests</h3>
              <p className="mt-1 text-xs text-slate-600">Take computer-based tests and exam prep directly in the portal.</p>
            </Link>
          )}
        </div>
      </section>

      {/* ACADEMIC PROGRAMS */}
      {programs.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-16">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <Badge variant="gold">Academic Pathways</Badge>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold mt-2">
                Dedicated Sections on One Campus
              </h2>
            </div>
            <Link href={`${basePath}/about`} className="text-sm font-semibold underline">
              Full School Profile →
            </Link>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {programs.map((prog) => (
              <Card key={prog.id} className="flex flex-col overflow-hidden p-0">
                <div style={{ backgroundColor: surfaceDark, borderBottom: `3px solid ${primary}` }} className="p-5 text-white">
                  <span className="text-xs uppercase tracking-wider text-slate-300">{prog.age_or_grade_range}</span>
                  <h3 className="font-serif text-2xl font-bold mt-1" style={{ color: primaryLight }}>
                    {prog.title}
                  </h3>
                </div>
                <div className="p-5 flex-1 flex flex-col gap-4">
                  <p className="text-sm text-slate-600">{prog.summary}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {((prog.class_levels as string[] | null) ?? []).map((lvl) => (
                      <Badge key={lvl} variant="neutral">{lvl}</Badge>
                    ))}
                  </div>
                  <Link
                    href={`${basePath}/programs/${prog.slug}`}
                    className="mt-auto inline-block rounded-lg bg-slate-950 px-4 py-2 text-center text-xs font-semibold text-amber-300 hover:bg-slate-900"
                  >
                    Explore {prog.title} →
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* LEADERSHIP SPOTLIGHT */}
      {leadLeader && (
        <section className="bg-[#f3ede0] py-16">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 md:grid-cols-12 items-center">
            {leaderPhotoUrl && (
              <div className="md:col-span-4">
                <img
                  src={leaderPhotoUrl}
                  alt={leadLeader.full_name}
                  className="w-full max-w-xs mx-auto rounded-2xl object-cover shadow-lg aspect-[4/5] object-top"
                  style={{ border: `3px solid ${primary}` }}
                />
              </div>
            )}
            <div className={leaderPhotoUrl ? 'md:col-span-8 space-y-4' : 'md:col-span-12 space-y-4'}>
              <Badge variant="gold">School Leadership</Badge>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold">{leadLeader.full_name}</h2>
              <p className="text-sm font-bold text-amber-800">{leadLeader.title}</p>
              <blockquote className="border-l-4 pl-4 text-slate-700 leading-relaxed" style={{ borderColor: primary }}>
                {leadLeader.bio}
              </blockquote>
              <Link href={`${basePath}/about`} className="inline-block rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950">
                Read Vision &amp; Leadership →
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* DAILY NOTICE BOARD */}
      <section className="mx-auto max-w-6xl px-4 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <Badge variant="gold">Daily Updates</Badge>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold mt-2">Daily Notice Board</h2>
          </div>
          <Link href={`${basePath}/notices`} className="text-sm font-semibold underline">
            All Notices →
          </Link>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {notices.length === 0 ? (
            <Card className="md:col-span-3 text-sm text-slate-600">No published notices yet.</Card>
          ) : (
            notices.map((n) => (
              <Card key={n.id} className="border-l-4" style={{ borderLeftColor: n.pinned ? '#b91c1c' : primary }}>
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                  <Badge variant={n.category === 'urgent' ? 'urgent' : 'gold'}>{n.category}</Badge>
                  {n.pinned && <Badge variant="neutral">Pinned</Badge>}
                  <span>{formatLagosDate(n.published_at || n.created_at)}</span>
                </div>
                <h3 className="font-bold text-slate-900 mb-2">{n.title}</h3>
                <p className="text-sm text-slate-600 line-clamp-4">{n.body}</p>
              </Card>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
