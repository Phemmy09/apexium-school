import Link from 'next/link';
import { headers } from 'next/headers';
import {
  Globe,
  Award,
  MonitorPlay,
  QrCode,
  Wallet,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Rocket,
  SlidersHorizontal,
  Users,
  MessageCircle,
  Mail,
  MapPin,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PricingCalculator } from '@/components/platform/PricingCalculator';
import { detectVisitorRegionFromHeaders } from '@/lib/geo/detect-server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isLocalPreviewMode } from '@/lib/tenant/local-preview';

export const dynamic = 'force-dynamic';

const CAPABILITIES = [
  {
    icon: Globe,
    title: 'Branded School Websites',
    body: 'Custom domain or subdomain sites with dedicated Early Years, Primary, and Secondary pages, daily notices, and event galleries.',
  },
  {
    icon: Award,
    title: 'Result Checker & Report Cards',
    body: 'Automated CA/Exam grading splits, teacher & principal auto-comments, scratch-card PIN protection, and stamped printable reports.',
  },
  {
    icon: MonitorPlay,
    title: 'CBT Exams & e-Learning',
    body: 'Timed online quizzes, assignments with instant scoring, and PIN-protected digital lessons tracked per student.',
  },
  {
    icon: QrCode,
    title: 'Smart Attendance & QR IDs',
    body: 'Staff and student clock-in feeds, printable gate & classroom QR posters, health reports, and digital ID cards.',
  },
  {
    icon: Wallet,
    title: 'Bursary, Payments & Receipts',
    body: 'Fee structures, termly invoices, live Paystack online fees, offline cash/POS sync, expenses, requisitions, and official receipts.',
  },
  {
    icon: Sparkles,
    title: 'AI Teaching Assistant',
    body: 'Generate curriculum-aligned lesson notes and CBT question banks directly inside the staff dashboard in seconds.',
  },
];

const STEPS = [
  {
    icon: Rocket,
    step: '01',
    title: 'Onboard in 60 Seconds',
    body: 'Enter your school name, pick your campus structure (Montessori, Primary, or College), and create your Owner login.',
  },
  {
    icon: SlidersHorizontal,
    step: '02',
    title: 'Customize Everything',
    body: 'Upload your logo, stamp, and signature, set termly fees, edit your vision/motto, add classes, subjects, and grading splits.',
  },
  {
    icon: Users,
    step: '03',
    title: 'Run Your School Digitally',
    body: 'Receive online admissions with instant reference emails, verify fee payments, approve staff, and publish results & CBT exams.',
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
  const locationLabel = region.city ? `${region.city}, ${region.countryName}` : region.countryName;

  return (
    <div className="min-h-screen bg-[#0D1017] text-slate-100">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:py-20 space-y-16">
        {/* Top Nav */}
        <nav className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant="gold" className="bg-amber-400/15 text-amber-300 border-amber-400/40">
              Apexium School OS
            </Badge>
            <span className="hidden sm:inline-flex items-center gap-1 text-xs text-emerald-400 font-medium">
              <ShieldCheck className="h-3.5 w-3.5" /> {region.complianceLabel}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-semibold">
            <Link href="/s/golden-triumphant" className="text-slate-300 hover:text-amber-300">
              Case Study
            </Link>
            <Link href="/admin" className="text-slate-300 hover:text-amber-300">
              Staff Login
            </Link>
            <Link href="/super-admin" className="text-slate-300 hover:text-amber-300">
              Super Admin
            </Link>
            <Link
              href={`/onboard?country=${encodeURIComponent(region.countryCode)}`}
              className="rounded-lg bg-amber-400 px-4 py-2 text-slate-950 font-bold hover:bg-amber-300 transition"
            >
              Onboard Your School
            </Link>
          </div>
        </nav>

        {/* Hero */}
        <header className="space-y-6 max-w-3xl">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            Localized for {locationLabel} ({region.currencySymbol} {region.currency}) • {region.complianceLabel}
          </div>
          <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-bold text-white leading-[1.08]">
            One Platform. Any School. Ready in 60 Seconds.
          </h1>
          <p className="text-slate-300 text-base sm:text-lg leading-relaxed">
            Built for discerning schools in {region.countryName} and worldwide — unify online
            admissions with instant email confirmation, {region.paymentRailSummary}, verified report
            cards ({region.examBoardsSummary}), CBT exams, smart attendance, and full self-service
            management under one roof.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href={`/onboard?country=${encodeURIComponent(region.countryCode)}`}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-lg hover:bg-amber-300 transition"
            >
              Onboard Your School Now <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/s/golden-triumphant"
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-white/5 px-6 py-3.5 text-sm font-semibold text-amber-200 hover:bg-white/10 transition"
            >
              View Live Case Study (Golden Triumphant)
            </Link>
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-6 py-3.5 text-sm font-semibold text-slate-200 hover:bg-white/10 transition"
            >
              Staff Admin Login
            </Link>
          </div>
        </header>

        {/* How It Works */}
        <section className="grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.step}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div className="h-9 w-9 rounded-lg bg-amber-400/15 text-amber-300 grid place-items-center">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-xs font-bold text-amber-400/70">STEP {s.step}</span>
                </div>
                <h2 className="font-serif text-lg font-bold text-white">{s.title}</h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{s.body}</p>
              </div>
            );
          })}
        </section>

        {/* Capabilities Grid */}
        <section className="space-y-6">
          <div className="space-y-1">
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-white">
              Everything Every School Needs Out of the Box
            </h2>
            <p className="text-sm text-slate-400">
              Each school manages its own branding, fees, classes, subjects, staff permissions,
              notices, gallery, admissions, and bursary independently.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <Card
                  key={cap.title}
                  className="bg-slate-900/80 border-amber-500/20 text-slate-100 space-y-3 hover:border-amber-400/50 transition"
                >
                  <div className="h-10 w-10 rounded-xl bg-amber-400/15 text-amber-300 grid place-items-center">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-serif text-xl font-bold text-white">{cap.title}</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">{cap.body}</p>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Dynamic Pricing & 90-Day Free Trial Calculator */}
        <PricingCalculator initialRegion={region} />

        {/* Featured Case Study */}
        <section className="rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-slate-900/90 to-emerald-900/20 p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Live Flagship Case Study
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-white">
              Golden Triumphant Montessori School &amp; College
            </h2>
            <p className="text-sm text-slate-300">
              A complete real-world deployment running Early Years / Montessori, Primary School
              (Basic 1–6), and Secondary College (JSS1–S.S III) on one unified campus.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/s/golden-triumphant"
              className="rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
            >
              Visit Website
            </Link>
            <Link
              href="/s/golden-triumphant/admissions"
              className="rounded-xl border border-amber-300/40 px-5 py-2.5 text-sm font-semibold text-amber-200 hover:bg-white/10"
            >
              Test Admissions
            </Link>
            <Link
              href="/s/golden-triumphant/portal"
              className="rounded-xl border border-white/25 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
            >
              Open Portal &amp; Fees
            </Link>
          </div>
        </section>

        {/* Active Schools Directory */}
        {schools.length > 0 && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-2xl font-bold text-white">
                Schools Running on Apexium
              </h2>
              <Link
                href="/onboard"
                className="text-xs font-bold text-amber-300 hover:underline inline-flex items-center gap-1"
              >
                + Add your school <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {schools.map((sch) => (
                <div
                  key={sch.id}
                  className="rounded-xl border border-white/10 bg-slate-900/60 p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <h3 className="font-bold text-white">{sch.name}</h3>
                    {sch.secondary_name && (
                      <p className="text-xs text-amber-300/90 mt-0.5">{sch.secondary_name}</p>
                    )}
                    <p className="font-mono text-[11px] text-slate-400 mt-1">/s/{sch.slug}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    <Link
                      href={`/s/${sch.slug}`}
                      className="rounded-lg bg-amber-400/15 border border-amber-400/30 px-3 py-1.5 text-amber-300 hover:bg-amber-400/25"
                    >
                      Website
                    </Link>
                    <Link
                      href={`/s/${sch.slug}/admissions`}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-slate-200 hover:bg-white/10"
                    >
                      Admissions
                    </Link>
                    <Link
                      href={`/s/${sch.slug}/portal`}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-slate-200 hover:bg-white/10"
                    >
                      Portal
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Contact Developer / Support Section */}
        <footer className="rounded-2xl border border-white/15 bg-slate-900/70 p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="font-serif text-2xl font-bold text-white">
              Need Help or Custom Setup? Message the Developer
            </h2>
            <p className="text-sm text-slate-300">
              Want a custom domain, migration assistance, staff training, or want us to onboard your
              school for you? Reach out directly on WhatsApp or email.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href="https://wa.me/14245460129?text=Hello%20Apexium%20School%20OS%2C%20I%20would%20like%20to%20discuss%20onboarding%20my%20school."
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-500 transition"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp: +1 424 546 0129
            </a>
            <a
              href="mailto:info@apexium.com.ng"
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-white/5 px-5 py-3 text-sm font-semibold text-amber-200 hover:bg-white/10 transition"
            >
              <Mail className="h-4 w-4" /> info@apexium.com.ng
            </a>
          </div>
        </footer>
      </div>

      {/* Floating WhatsApp CTA */}
      <a
        href="https://wa.me/14245460129?text=Hello%20Apexium%20School%20OS%2C%20I%20would%20like%20to%20discuss%20onboarding%20my%20school."
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Message the developer on WhatsApp"
        className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-3 text-xs sm:text-sm font-bold text-white shadow-xl hover:bg-emerald-500 transition"
      >
        <MessageCircle className="h-4 w-4" /> WhatsApp Us
      </a>
    </div>
  );
}
