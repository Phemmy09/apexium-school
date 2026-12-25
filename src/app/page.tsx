import Link from 'next/link';
import { headers } from 'next/headers';
import { PricingCalculator } from '@/components/platform/PricingCalculator';
import { detectVisitorRegionFromHeaders } from '@/lib/geo/detect-server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isLocalPreviewMode } from '@/lib/tenant/local-preview';

export const dynamic = 'force-dynamic';

const CAPABILITIES = [
  {
    title: 'School Website',
    body: 'A tailored public presence with dedicated pages for Early Years, Primary, and Senior School, leadership profiles, notices, and photography.',
  },
  {
    title: 'Online Admissions',
    body: 'Prospective families apply online, receive formal reference confirmations, schedule campus visits, and view admission offer letters.',
  },
  {
    title: 'Reports & Examinations',
    body: 'Structured grading splits, master broadsheets, teacher commentary, printable report cards, and timed computer-based assessments.',
  },
  {
    title: 'Tuition & Bursary',
    body: 'Termly fee schedules, online payment collection, dedicated accounts, stamped receipts, expense ledgers, and inventory tracking.',
  },
  {
    title: 'Attendance & Safeguarding',
    body: 'Verified campus arrival logs, class registers, digital student ID cards, authorised pick-up codes, and parent arrival notices.',
  },
  {
    title: 'Academic Preparation',
    body: 'Clean digital tools for preparing structured lesson notes, examination papers, and classroom resources across every subject.',
  },
];

async function getActiveSchools(): Promise<
  Array<{ id: string; name: string; secondary_name: string | null; slug: string }>
> {
  if (isLocalPreviewMode()) {
    return [
      {
        id: 'local-gt',
        name: 'Golden Triumphant Montessori School',
        secondary_name: 'Golden Triumphant College',
        slug: 'golden-triumphant',
      },
    ];
  }
  try {
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from('schools')
      .select('id, name, secondary_name, slug')
      .in('status', ['active', 'trial'])
      .order('created_at', { ascending: true })
      .limit(12);
    return (data ?? []) as Array<{
      id: string;
      name: string;
      secondary_name: string | null;
      slug: string;
    }>;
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
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#132238] border-b border-white/10 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <Link href="/" className="font-serif text-2xl font-normal tracking-wide text-white">
            Apexium Schools
          </Link>
          <nav className="flex flex-wrap items-center gap-6 text-[11px] uppercase tracking-[0.16em] text-white/85">
            <Link href="/s/golden-triumphant" className="hover:text-white transition-colors">
              Case Study
            </Link>
            <Link href="#pricing" className="hover:text-white transition-colors">
              Plans
            </Link>
            <Link href="/admin" className="hover:text-white transition-colors">
              Staff Login
            </Link>
            <Link href="/super-admin" className="hidden sm:inline hover:text-white transition-colors">
              Administration
            </Link>
            <Link
              href={`/onboard?country=${encodeURIComponent(region.countryCode)}`}
              className="border border-white/75 px-5 py-2 text-white hover:bg-white hover:text-[#132238] transition-colors"
            >
              Register School
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="relative bg-[#132238] text-white overflow-hidden">
        <img
          src="/preview-assets/golden-triumphant/career-business-1.jpg"
          alt="School campus pupils"
          className="absolute inset-0 h-full w-full object-cover object-top"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(19,34,56,0.92) 0%, rgba(19,34,56,0.82) 55%, rgba(19,34,56,0.68) 100%)',
          }}
        />
        <div className="relative z-10 mx-auto max-w-6xl px-4 py-24 sm:py-32">
          <div className="max-w-3xl space-y-6">
            <p className="text-[11px] uppercase tracking-[0.24em] text-[#E6D6B8]">
              {region.countryName} &middot; {region.complianceLabel}
            </p>
            <h1 className="font-serif font-normal text-4xl sm:text-6xl leading-[1.08] text-white">
              Websites and Digital Portals for Distinguished Schools
            </h1>
            <p className="text-base sm:text-lg text-white/85 leading-relaxed max-w-2xl">
              An isolated school platform uniting bespoke websites, online admissions, academic
              reporting ({region.examBoardsSummary}), and {region.paymentRailSummary} under your
              own school identity.
            </p>
            <div className="flex flex-wrap gap-4 pt-4">
              <Link
                href={`/onboard?country=${encodeURIComponent(region.countryCode)}`}
                className="bg-white px-7 py-3.5 text-[11px] uppercase tracking-[0.18em] font-semibold text-[#132238] hover:bg-[#F6F4EF] transition-colors"
              >
                Register Your School
              </Link>
              <Link
                href="/s/golden-triumphant"
                className="border border-white/75 px-7 py-3.5 text-[11px] uppercase tracking-[0.18em] font-semibold text-white hover:bg-white hover:text-[#132238] transition-colors"
              >
                View Case Study
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Capabilities */}
      <section className="bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 space-y-16">
          <div className="mx-auto max-w-3xl text-center space-y-5">
            <div className="mx-auto h-px w-12 bg-[#9E2A4B]" />
            <h2 className="font-serif font-normal text-3xl sm:text-5xl text-[#132238] leading-tight">
              Quietly Engineered for Daily School Life
            </h2>
            <p className="text-sm sm:text-base text-[#4F5A69] leading-relaxed">
              Each school operates in its own isolated environment, managing its branding,
              divisions, staff permissions, notices, admissions, and accounts independently.
            </p>
          </div>

          <div className="grid gap-x-12 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((cap) => (
              <div key={cap.title} className="border-t border-[#DDD7CC] pt-6 space-y-2.5">
                <h3 className="font-serif font-normal text-2xl text-[#132238]">{cap.title}</h3>
                <p className="text-sm text-[#4F5A69] leading-relaxed">{cap.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Case Study */}
      <section className="bg-[#F6F4EF] py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 grid gap-12 lg:grid-cols-12 items-center">
          <div className="lg:col-span-6">
            <div className="aspect-[4/3] w-full overflow-hidden bg-[#132238]">
              <img
                src="/preview-assets/golden-triumphant/career-banker.jpg"
                alt="Golden Triumphant Montessori School pupils"
                className="h-full w-full object-cover object-top"
              />
            </div>
          </div>
          <div className="lg:col-span-6 space-y-5">
            <div className="h-px w-10 bg-[#9E2A4B]" />
            <p className="text-[10px] uppercase tracking-[0.22em] text-[#9E2A4B]">
              Featured Case Study
            </p>
            <h2 className="font-serif font-normal text-3xl sm:text-4xl text-[#132238] leading-tight">
              Golden Triumphant Montessori School &amp; College
            </h2>
            <p className="text-sm text-[#4F5A69] leading-[1.8]">
              A unified campus spanning Early Years Montessori, Primary School, and Secondary
              College — presenting admissions, results, notices, gallery photography, and fee
              management with refined clarity.
            </p>
            <div className="flex flex-wrap gap-6 pt-2 text-[11px] uppercase tracking-[0.16em] text-[#132238]">
              <Link
                href="/s/golden-triumphant"
                className="border-b border-[#132238] pb-1 hover:opacity-70 transition-opacity"
              >
                Visit Website
              </Link>
              <Link
                href="/s/golden-triumphant/admissions"
                className="border-b border-[#132238] pb-1 hover:opacity-70 transition-opacity"
              >
                Admissions
              </Link>
              <Link
                href="/s/golden-triumphant/portal"
                className="border-b border-[#132238] pb-1 hover:opacity-70 transition-opacity"
              >
                Parent Portal
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Plans & Regional Pricing */}
      <section id="pricing" className="bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4">
          <PricingCalculator initialRegion={region} />
        </div>
      </section>

      {/* Active Schools Directory */}
      {schools.length > 0 && (
        <section className="bg-[#F6F4EF] border-t border-[#DDD7CC] py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className="font-serif font-normal text-3xl text-[#132238]">
                Schools on Apexium
              </h2>
              <Link
                href={`/onboard?country=${encodeURIComponent(region.countryCode)}`}
                className="text-[11px] uppercase tracking-[0.18em] text-[#132238] border-b border-[#132238] pb-1 hover:opacity-70"
              >
                Register Your School
              </Link>
            </div>
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {schools.map((sch) => (
                <div key={sch.id} className="border-t border-[#CFC8BC] pt-5 space-y-2.5">
                  <h3 className="font-serif text-2xl text-[#132238]">{sch.name}</h3>
                  {sch.secondary_name && (
                    <p className="text-xs uppercase tracking-[0.14em] text-[#7A8390]">
                      &amp; {sch.secondary_name}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-5 pt-2 text-[11px] uppercase tracking-[0.14em] text-[#132238]">
                    <Link href={`/s/${sch.slug}`} className="border-b border-[#132238]/60 pb-0.5 hover:border-[#132238]">
                      Website
                    </Link>
                    <Link href={`/s/${sch.slug}/admissions`} className="border-b border-[#132238]/60 pb-0.5 hover:border-[#132238]">
                      Admissions
                    </Link>
                    <Link href={`/s/${sch.slug}/portal`} className="border-b border-[#132238]/60 pb-0.5 hover:border-[#132238]">
                      Portal
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Heritage Footer */}
      <footer className="bg-[#0F1B2D] border-t-2 border-[#9E2A4B] text-white/80 py-14">
        <div className="mx-auto max-w-6xl px-4 flex flex-wrap items-start justify-between gap-8">
          <div className="space-y-2 max-w-md">
            <p className="font-serif text-2xl text-white">Apexium Schools</p>
            <p className="text-xs text-white/65 leading-relaxed">
              For bespoke school websites, custom domain setup, data migration, or private
              demonstrations, please contact our office directly.
            </p>
          </div>
          <div className="space-y-2 text-sm text-white/80">
            <p>
              <a
                href="mailto:info@apexium.com.ng"
                className="underline underline-offset-4 decoration-white/30 hover:text-white"
              >
                info@apexium.com.ng
              </a>
            </p>
            <p>
              <a
                href={`https://wa.me/14245460129?text=${encodeURIComponent(
                  `Hello Apexium Schools, I would like to discuss onboarding my school in ${region.countryName}.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4 decoration-white/30 hover:text-white"
              >
                WhatsApp: +1 424 546 0129
              </a>
            </p>
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-4 mt-10 pt-6 border-t border-white/10 text-[11px] tracking-[0.08em] text-white/45">
          &copy; {new Date().getFullYear()} Apexium Schools. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
