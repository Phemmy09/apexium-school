import Link from 'next/link';
import { headers } from 'next/headers';
import { MarketingFilmsShowcase } from '@/components/platform/MarketingFilmsShowcase';
import { detectVisitorRegionFromHeaders } from '@/lib/geo/detect-server';

export const dynamic = 'force-dynamic';

export default async function ApexiumFilmsPage() {
  const region = await detectVisitorRegionFromHeaders(await headers());

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#0f172a]">
      <header className="bg-[#0f1d33] text-white border-b border-white/10">
        <div className="mx-auto max-w-6xl px-4 py-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] uppercase tracking-[0.18em] text-white/75">
            <Link href="/" className="hover:text-white transition-colors">
              &larr; Apexium Schools
            </Link>
            <Link
              href={`/onboard?country=${encodeURIComponent(region.countryCode)}`}
              className="border border-amber-300/80 px-4 py-1.5 text-amber-200 hover:bg-amber-400 hover:text-slate-950 transition-colors font-bold"
            >
              Register Your School
            </Link>
          </div>
          <h1 className="font-serif font-normal text-3xl sm:text-5xl text-white">
            Complete Step-by-Step Walkthrough
          </h1>
          <p className="text-sm sm:text-base text-white/80 max-w-3xl leading-relaxed">
            Watch how a school goes from self-registration to full digital campus — covering
            onboarding, branding, admissions, student results, CBT exams, fee payments, anti-cheat
            QR attendance, safe pick-up, bursary sync, and executive oversight.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
        <MarketingFilmsShowcase countryCode={region.countryCode} />
      </main>
    </div>
  );
}
