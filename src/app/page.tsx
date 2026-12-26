import Link from 'next/link';
import { headers } from 'next/headers';
import { PricingCalculator } from '@/components/platform/PricingCalculator';
import { ApexiumCinematicIntro } from '@/components/platform/ApexiumCinematicIntro';
import { detectVisitorRegionFromHeaders } from '@/lib/geo/detect-server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isLocalPreviewMode } from '@/lib/tenant/local-preview';

export const dynamic = 'force-dynamic';

const ONBOARDING_STEPS = [
  {
    numeral: 'I',
    title: 'Register',
    body: 'Submit your school profile, academic structure, and administrator credentials in minutes.',
  },
  {
    numeral: 'II',
    title: 'Personalise',
    body: 'Upload your school crest, official stamp, leadership portraits, termly fee schedule, and divisions.',
  },
  {
    numeral: 'III',
    title: 'Invite Staff',
    body: 'Approve bursars, heads of department, and teachers with structured role-based permissions.',
  },
  {
    numeral: 'IV',
    title: 'Welcome Families',
    body: 'Open admissions, publish term updates, share verified reports, and collect fees online.',
  },
];

async function getActiveSchools(): Promise<
  Array<{ id: string; name: string; slug: string }>
> {
  if (isLocalPreviewMode()) {
    return [
      {
        id: 'local-gt',
        name: 'Golden Triumphant Montessori School',
        slug: 'golden-triumphant',
      },
    ];
  }
  try {
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from('schools')
      .select('id, name, slug')
      .in('status', ['active', 'trial'])
      .order('created_at', { ascending: true })
      .limit(12);
    return (data ?? []) as Array<{ id: string; name: string; slug: string }>;
  } catch {
    return [];
  }
}

export default async function PlatformRootPage({
  searchParams,
}: {
  searchParams?: Promise<{ country?: string; region?: string }>;
}) {
  const sp = searchParams ? await searchParams : {};
  const region = await detectVisitorRegionFromHeaders(
    await headers(),
    sp.country || sp.region
  );
  const schools = await getActiveSchools();

  return (
    <div className="min-h-screen bg-white text-[#1D2430]">
      <ApexiumCinematicIntro />
      {/* 1. FULL-VIEWPORT HERO WITH OVERLAID TRANSPARENT HEADER */}
      <section className="relative min-h-[86vh] flex flex-col justify-between bg-[#132238] text-white overflow-hidden">
        <img
          src="/brand/hero-campus.jpg"
          alt="Historic stone school quadrangle and manicured lawn"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(19,34,56,0.72) 0%, rgba(19,34,56,0.42) 44%, rgba(19,34,56,0.88) 100%)',
          }}
        />

        {/* Overlaid Header */}
        <header className="relative z-20 border-b border-white/15">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5">
            <Link href="/" className="flex flex-col leading-none">
              <span className="font-serif text-2xl sm:text-3xl font-normal tracking-wide text-white">
                Apexium
              </span>
              <span className="text-[9px] uppercase tracking-[0.26em] text-[#E6D6B8] mt-1">
                For Schools
              </span>
            </Link>

            <nav className="flex flex-wrap items-center gap-5 sm:gap-7 text-[11px] uppercase tracking-[0.16em] text-white/90">
              <a href="#discover" className="hover:text-white transition-colors">
                Platform
              </a>
              <a href="#journey" className="hidden sm:inline hover:text-white transition-colors">
                Journey
              </a>
              <a href="#pricing" className="hover:text-white transition-colors">
                Plans
              </a>
              <a href="#schools" className="hidden md:inline hover:text-white transition-colors">
                Case Studies
              </a>
              <Link href="/films" className="hover:text-white transition-colors">
                Walkthrough
              </Link>
              <Link href="/admin" className="hover:text-white transition-colors">
                Staff Login
              </Link>
              <Link
                href={`/onboard?country=${encodeURIComponent(region.countryCode)}`}
                className="border border-white/80 px-5 py-2 text-white hover:bg-white hover:text-[#132238] transition-colors"
              >
                Register
              </Link>
            </nav>
          </div>
        </header>

        {/* Hero Copy */}
        <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-20 pt-28 sm:pb-24 sm:pt-36">
          <div className="max-w-3xl space-y-6">
            <p className="text-[11px] uppercase tracking-[0.24em] text-[#E6D6B8]">
              {region.countryName} &middot; {region.complianceLabel}
            </p>
            <h1 className="font-serif font-normal text-4xl sm:text-6xl lg:text-[68px] leading-[1.06] text-white">
              A Complete, Future-Ready Digital Home for Distinguished Schools
            </h1>
            <p className="font-serif italic text-xl sm:text-2xl text-[#E6D6B8]">
              Designed with restraint. Tailored to every campus. Built to endure.
            </p>
            <div className="flex flex-wrap gap-4 pt-3">
              <Link
                href={`/onboard?country=${encodeURIComponent(region.countryCode)}`}
                className="bg-white px-7 py-3.5 text-[11px] uppercase tracking-[0.18em] font-semibold text-[#132238] hover:bg-[#F6F4EF] transition-colors"
              >
                Register Your School
              </Link>
              <a
                href="#discover"
                className="border border-white/75 px-7 py-3.5 text-[11px] uppercase tracking-[0.18em] font-semibold text-white hover:bg-white hover:text-[#132238] transition-colors"
              >
                Explore the Platform
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 2. WELCOME & AUDIENCE PATHWAYS */}
      <section className="bg-white py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 space-y-16">
          <div className="mx-auto max-w-3xl text-center space-y-6">
            <div className="mx-auto h-px w-14 bg-[#9E2A4B]" />
            <h2 className="font-serif font-normal text-3xl sm:text-[42px] leading-[1.22] text-[#132238]">
              Welcome to Apexium &mdash; crafted for schools that value clarity, permanence, and
              academic distinction.
            </h2>
            <p className="text-sm sm:text-base text-[#4F5A69] leading-relaxed max-w-2xl mx-auto">
              Every institution receives its own private digital estate, uniting bespoke school
              websites, {region.examBoardsSummary} academic reporting, and{' '}
              {region.paymentRailSummary}.
            </p>
          </div>

          <div className="grid border-y border-[#DDD7CC] divide-y md:divide-y-0 md:grid-cols-3 md:divide-x divide-[#DDD7CC]">
            <div className="py-8 md:pr-8 space-y-3">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#9E2A4B]">
                For Proprietors &amp; Heads
              </p>
              <h3 className="font-serif text-2xl text-[#132238]">Institutional Identity</h3>
              <p className="text-sm text-[#4F5A69] leading-relaxed">
                Present your vision, academic divisions, leadership, and admissions calendar with
                dignity under your own name.
              </p>
              <Link
                href={`/onboard?country=${encodeURIComponent(region.countryCode)}`}
                className="inline-block pt-1 text-[11px] uppercase tracking-[0.16em] text-[#132238] border-b border-[#132238]/60 hover:border-[#132238] pb-0.5"
              >
                Register Your School
              </Link>
            </div>

            <div className="py-8 md:px-8 space-y-3">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#9E2A4B]">
                For Bursars &amp; Administration
              </p>
              <h3 className="font-serif text-2xl text-[#132238]">Ordered Operations</h3>
              <p className="text-sm text-[#4F5A69] leading-relaxed">
                Govern fee schedules, official receipts, expense ledgers, staff approvals, and
                campus attendance from a single quiet desk.
              </p>
              <a
                href="#pricing"
                className="inline-block pt-1 text-[11px] uppercase tracking-[0.16em] text-[#132238] border-b border-[#132238]/60 hover:border-[#132238] pb-0.5"
              >
                Review Plans
              </a>
            </div>

            <div className="py-8 md:pl-8 space-y-3">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#9E2A4B]">
                For Parents &amp; Pupils
              </p>
              <h3 className="font-serif text-2xl text-[#132238]">A Connected Portal</h3>
              <p className="text-sm text-[#4F5A69] leading-relaxed">
                Submit applications, check verified termly reports, complete scheduled
                examinations, and settle tuition with immediate receipts.
              </p>
              <a
                href="#schools"
                className="inline-block pt-1 text-[11px] uppercase tracking-[0.16em] text-[#132238] border-b border-[#132238]/60 hover:border-[#132238] pb-0.5"
              >
                View Case Studies
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 3. FOUR ALTERNATING 60/40 EDITORIAL PILLARS */}
      <div id="discover">
        {/* Pillar A: Limestone, Photo Left */}
        <section className="bg-[#F6F4EF] py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 grid gap-10 lg:gap-16 lg:grid-cols-12 items-center">
            <div className="lg:col-span-7">
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#132238]">
                <img
                  src="/brand/pillar-website.jpg"
                  alt="Historic school courtyard and stone facades"
                  className="h-full w-full object-cover object-center"
                />
              </div>
            </div>
            <div className="lg:col-span-5 space-y-5">
              <div className="h-px w-10 bg-[#9E2A4B]" />
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#9E2A4B]">
                01 &middot; Institutional Presence
              </p>
              <h2 className="font-serif font-normal text-3xl sm:text-4xl text-[#132238] leading-tight">
                Your School Website
              </h2>
              <p className="text-sm sm:text-base text-[#4F5A69] leading-[1.8]">
                Each school receives an editorial website structured around Early Years, Primary,
                and Senior School divisions, complete with leadership profiles, news and notices,
                and curated campus photography.
              </p>
            </div>
          </div>
        </section>

        {/* Pillar B: White, Photo Right */}
        <section className="bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 grid gap-10 lg:gap-16 lg:grid-cols-12 items-center">
            <div className="lg:col-span-5 space-y-5 order-2 lg:order-1">
              <div className="h-px w-10 bg-[#9E2A4B]" />
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#9E2A4B]">
                02 &middot; Inside the Classroom
              </p>
              <h2 className="font-serif font-normal text-3xl sm:text-4xl text-[#132238] leading-tight">
                Reports, Examinations &amp; Learning
              </h2>
              <p className="text-sm sm:text-base text-[#4F5A69] leading-[1.8]">
                Configure continuous assessment and examination weightings, generate master
                broadsheets with behavioural ratings, publish stamped printable report cards, and
                host timed examinations alongside digital lesson libraries.
              </p>
            </div>
            <div className="lg:col-span-7 order-1 lg:order-2">
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#132238]">
                <img
                  src="/brand/pillar-academics.jpg"
                  alt="Timber-panelled school library and seminar hall"
                  className="h-full w-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Pillar C: Limestone, Photo Left */}
        <section className="bg-[#F6F4EF] py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 grid gap-10 lg:gap-16 lg:grid-cols-12 items-center">
            <div className="lg:col-span-7">
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#132238]">
                <img
                  src="/brand/pillar-admissions.jpg"
                  alt="Sandstone campus facade overlooking manicured lawns"
                  className="h-full w-full object-cover object-center"
                />
              </div>
            </div>
            <div className="lg:col-span-5 space-y-5">
              <div className="h-px w-10 bg-[#9E2A4B]" />
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#9E2A4B]">
                03 &middot; Prospective Families
              </p>
              <h2 className="font-serif font-normal text-3xl sm:text-4xl text-[#132238] leading-tight">
                Admissions &amp; Campus Visits
              </h2>
              <p className="text-sm sm:text-base text-[#4F5A69] leading-[1.8]">
                Guide prospective families from initial enquiry to enrolment with online
                application forms, formal reference emails, scheduled campus tour bookings, status
                tracking, and printable admission offer letters.
              </p>
            </div>
          </div>
        </section>

        {/* Pillar D: White, Photo Right */}
        <section className="bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 grid gap-10 lg:gap-16 lg:grid-cols-12 items-center">
            <div className="lg:col-span-5 space-y-5 order-2 lg:order-1">
              <div className="h-px w-10 bg-[#9E2A4B]" />
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#9E2A4B]">
                04 &middot; Administration &amp; Safeguarding
              </p>
              <h2 className="font-serif font-normal text-3xl sm:text-4xl text-[#132238] leading-tight">
                Bursary, Fees &amp; Campus Safety
              </h2>
              <p className="text-sm sm:text-base text-[#4F5A69] leading-[1.8]">
                Manage termly tuition structures, online settlement, dedicated virtual accounts,
                stamped receipts, expenses, and inventory alongside verified attendance registers,
                digital student IDs, and authorised pick-up codes.
              </p>
            </div>
            <div className="lg:col-span-7 order-1 lg:order-2">
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#132238]">
                <img
                  src="/brand/pillar-future.jpg"
                  alt="Modern learning studio inside restored heritage school building"
                  className="h-full w-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 4. IN NUMBERS BAND */}
      <section className="bg-[#132238] text-white py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 space-y-12">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/15 pb-6">
            <h2 className="font-serif font-normal text-3xl sm:text-4xl text-white">
              Apexium in Figures
            </h2>
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#E6D6B8]">
              Built for Longevity
            </p>
          </div>

          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-white/15">
            <div className="space-y-2 lg:pr-8">
              <p className="font-serif font-normal text-5xl sm:text-6xl text-white">90</p>
              <p className="text-xs uppercase tracking-[0.16em] text-[#E6D6B8]">
                Days Complimentary
              </p>
              <p className="text-xs text-white/65 leading-relaxed">
                Explore every academic and administrative feature before selecting a plan.
              </p>
            </div>

            <div className="space-y-2 lg:px-8">
              <p className="font-serif font-normal text-5xl sm:text-6xl text-white">100%</p>
              <p className="text-xs uppercase tracking-[0.16em] text-[#E6D6B8]">
                Isolated Estates
              </p>
              <p className="text-xs text-white/65 leading-relaxed">
                Strict per-school database separation for pupil, parent, and financial records.
              </p>
            </div>

            <div className="space-y-2 lg:px-8">
              <p className="font-serif font-normal text-5xl sm:text-6xl text-white">4</p>
              <p className="text-xs uppercase tracking-[0.16em] text-[#E6D6B8]">
                Transparent Tiers
              </p>
              <p className="text-xs text-white/65 leading-relaxed">
                Pricing calibrated to your location, pupil roll, staff, and campuses.
              </p>
            </div>

            <div className="space-y-2 lg:pl-8">
              <p className="font-serif font-normal text-5xl sm:text-6xl text-white">1</p>
              <p className="text-xs uppercase tracking-[0.16em] text-[#E6D6B8]">
                Unified Office
              </p>
              <p className="text-xs text-white/65 leading-relaxed">
                Website, admissions, examinations, attendance, and bursary under one roof.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. THE ONBOARDING JOURNEY */}
      <section id="journey" className="bg-[#F6F4EF] py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 space-y-12">
          <div className="space-y-3 max-w-2xl">
            <div className="h-px w-10 bg-[#9E2A4B]" />
            <h2 className="font-serif font-normal text-3xl sm:text-5xl text-[#132238]">
              The Onboarding Journey
            </h2>
            <p className="text-sm text-[#4F5A69] leading-relaxed">
              From registration to welcoming your first cohort of families online.
            </p>
          </div>

          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {ONBOARDING_STEPS.map((step) => (
              <div key={step.numeral} className="border-t border-[#CFC8BC] pt-6 space-y-2.5">
                <p className="font-serif italic text-xl text-[#9E2A4B]">{step.numeral}.</p>
                <h3 className="font-serif font-normal text-2xl text-[#132238]">{step.title}</h3>
                <p className="text-sm text-[#4F5A69] leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. FEES & PLANS */}
      <section id="pricing" className="bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4">
          <PricingCalculator initialRegion={region} />
        </div>
      </section>

      {/* 7. ONBOARDED SCHOOLS & CASE STUDIES (LINKS ONLY) */}
      <section id="schools" className="bg-[#F6F4EF] border-t border-[#DDD7CC] py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 space-y-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="h-px w-10 bg-[#9E2A4B]" />
              <h2 className="font-serif font-normal text-3xl sm:text-4xl text-[#132238]">
                Onboarded Schools &amp; Case Studies
              </h2>
            </div>
            <Link
              href={`/onboard?country=${encodeURIComponent(region.countryCode)}`}
              className="text-[11px] uppercase tracking-[0.18em] text-[#132238] border-b border-[#132238] pb-1 hover:opacity-70 transition-opacity"
            >
              Register Your School
            </Link>
          </div>

          {schools.length === 0 ? (
            <p className="border-t border-[#CFC8BC] pt-6 text-sm text-[#4F5A69]">
              Visit our office to arrange a private demonstration.
            </p>
          ) : (
            <div className="divide-y divide-[#CFC8BC] border-y border-[#CFC8BC]">
              {schools.map((sch) => (
                <div
                  key={sch.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-6"
                >
                  <span className="font-serif text-2xl sm:text-3xl text-[#132238]">
                    {sch.name}
                  </span>
                  <Link
                    href={`/s/${sch.slug}`}
                    className="text-[11px] uppercase tracking-[0.18em] text-[#132238] border-b border-[#132238] pb-1 hover:opacity-70 transition-opacity shrink-0"
                  >
                    Visit School
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 8. HERITAGE MULTI-COLUMN FOOTER */}
      <footer className="bg-[#0F1B2D] border-t-2 border-[#9E2A4B] text-white/80 py-16">
        <div className="mx-auto max-w-6xl px-4 grid gap-10 md:grid-cols-4">
          <div className="space-y-3">
            <p className="font-serif text-2xl text-white leading-none">Apexium</p>
            <p className="text-[9px] uppercase tracking-[0.26em] text-[#C4A56A]">For Schools</p>
            <p className="text-xs text-white/60 leading-relaxed pt-2">
              Bespoke websites, admissions, academic reporting, and bursary management for
              independent and private schools.
            </p>
          </div>

          <div>
            <h4 className="text-[10px] uppercase tracking-[0.2em] text-[#C4A56A] mb-4 font-semibold">
              Platform
            </h4>
            <ul className="space-y-2.5 text-sm text-white/75">
              <li>
                <a href="#discover" className="hover:text-white transition-colors">
                  Overview
                </a>
              </li>
              <li>
                <a href="#journey" className="hover:text-white transition-colors">
                  Onboarding Journey
                </a>
              </li>
              <li>
                <a href="#pricing" className="hover:text-white transition-colors">
                  Fees &amp; Plans
                </a>
              </li>
              <li>
                <Link
                  href={`/onboard?country=${encodeURIComponent(region.countryCode)}`}
                  className="hover:text-white transition-colors"
                >
                  Register Your School
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-[10px] uppercase tracking-[0.2em] text-[#C4A56A] mb-4 font-semibold">
              Administration
            </h4>
            <ul className="space-y-2.5 text-sm text-white/75">
              <li>
                <a href="#schools" className="hover:text-white transition-colors">
                  Case Studies
                </a>
              </li>
              <li>
                <Link href="/films" className="hover:text-white transition-colors">
                  Walkthrough
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-white transition-colors">
                  Staff Login
                </Link>
              </li>
              <li>
                <Link href="/super-admin" className="hover:text-white transition-colors">
                  Platform Office
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-[10px] uppercase tracking-[0.2em] text-[#C4A56A] mb-4 font-semibold">
              Enquiries
            </h4>
            <ul className="space-y-2.5 text-sm text-white/75">
              <li>
                <a
                  href="mailto:info@apexium.com.ng"
                  className="underline underline-offset-4 decoration-white/30 hover:text-white"
                >
                  info@apexium.com.ng
                </a>
              </li>
              <li>
                <a
                  href={`https://wa.me/14245460129?text=${encodeURIComponent(
                    `Hello Apexium, I would like to discuss onboarding my school in ${region.countryName}.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 decoration-white/30 hover:text-white"
                >
                  WhatsApp: +1 424 546 0129
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mx-auto max-w-6xl px-4 mt-12 pt-6 border-t border-white/10 text-[11px] tracking-[0.08em] text-white/45">
          &copy; {new Date().getFullYear()} Apexium. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
