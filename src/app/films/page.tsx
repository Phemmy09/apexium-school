import Link from 'next/link';
import { headers } from 'next/headers';
import { MarketingFilmsShowcase } from '@/components/platform/MarketingFilmsShowcase';
import { detectVisitorRegionFromHeaders } from '@/lib/geo/detect-server';

export const dynamic = 'force-dynamic';

export default async function ApexiumFilmsPage() {
  const region = await detectVisitorRegionFromHeaders(await headers());

  return (
    <div className="min-h-screen bg-[#F6F4EF] text-[#1D2430]">
      <header className="bg-[#132238] text-white border-b border-white/10">
        <div className="mx-auto max-w-6xl px-4 py-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] uppercase tracking-[0.18em] text-white/75">
            <Link href="/" className="hover:text-white transition-colors">
              &larr; Apexium Schools
            </Link>
            <Link
              href={`/onboard?country=${encodeURIComponent(region.countryCode)}`}
              className="border border-white/75 px-4 py-1.5 text-white hover:bg-white hover:text-[#132238] transition-colors"
            >
              Register Your School
            </Link>
          </div>
          <h1 className="font-serif font-normal text-3xl sm:text-5xl text-white">
            Five Stories for School Leaders
          </h1>
          <p className="text-sm text-white/80 max-w-2xl leading-relaxed">
            Five short editorial films exploring admissions, bursary clarity, end-of-term
            reporting, campus safeguarding, and institutional legacy.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16 space-y-12">
        <MarketingFilmsShowcase countryCode={region.countryCode} />
      </main>
    </div>
  );
}
