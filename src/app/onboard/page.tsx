import Link from 'next/link';
import { headers } from 'next/headers';
import { PublicOnboardForm } from '@/components/platform/PublicOnboardForm';
import { getPublicEnv } from '@/lib/env';
import { detectVisitorRegionFromHeaders } from '@/lib/geo/detect-server';
import type { BillingCycle, PaidTierId } from '@/lib/billing/pricing';

export const dynamic = 'force-dynamic';

function parseTier(raw?: string): { tier: PaidTierId; explicit: boolean } {
  const clean = (raw || '').trim().toLowerCase();
  if (clean === 'starter' || clean === 'growth' || clean === 'prestige') {
    return { tier: clean, explicit: true };
  }
  return { tier: 'starter', explicit: false };
}

export default async function OnboardSchoolPage({
  searchParams,
}: {
  searchParams?: Promise<{ tier?: string; cycle?: string; country?: string; region?: string }>;
}) {
  const sp = searchParams ? await searchParams : {};
  const pub = getPublicEnv();
  const domain = pub.NEXT_PUBLIC_PLATFORM_DOMAIN || 'school.apexium.com.ng';
  const region = await detectVisitorRegionFromHeaders(
    await headers(),
    sp.country || sp.region
  );
  const { tier: initialTier, explicit: hasExplicitTier } = parseTier(sp.tier);
  const initialCycle: BillingCycle = sp.cycle === 'annual' ? 'annual' : 'monthly';

  return (
    <div className="min-h-screen bg-[#F6F4EF] text-[#1D2430]">
      <header className="bg-[#132238] text-white border-b border-white/10">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:py-12 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] uppercase tracking-[0.18em] text-white/75">
            <Link href="/" className="hover:text-white transition-colors">
              &larr; Apexium Schools
            </Link>
            <span className="text-[#E6D6B8]">
              {region.countryName} &middot; {region.complianceLabel}
            </span>
          </div>
          <h1 className="font-serif font-normal text-3xl sm:text-5xl text-white">
            Register Your School
          </h1>
          <p className="text-sm text-white/80 max-w-2xl leading-relaxed">
            Establish your school website, admissions desk, parent portal, and accounts office.
            Every new school begins with a complimentary 90-day trial.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:py-14 space-y-8">
        <PublicOnboardForm
          platformDomain={domain}
          initialRegion={region}
          initialTier={initialTier}
          initialCycle={initialCycle}
          hasExplicitTier={hasExplicitTier}
        />

        <div className="text-center text-xs text-[#4F5A69] space-y-2 pb-6">
          <p>
            Already registered?{' '}
            <Link href="/admin" className="text-[#132238] underline underline-offset-4">
              Staff Sign In
            </Link>{' '}
            &middot;{' '}
            <Link href="/s/golden-triumphant" className="text-[#132238] underline underline-offset-4">
              View Case Study
            </Link>
          </p>
          <p>
            Assistance:{' '}
            <a
              href={`https://wa.me/14245460129?text=${encodeURIComponent(
                `Hello Apexium Schools, I would like assistance registering my school in ${region.countryName}.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#132238] underline underline-offset-4"
            >
              WhatsApp +1 424 546 0129
            </a>{' '}
            &middot;{' '}
            <a href="mailto:info@apexium.com.ng" className="text-[#132238] underline underline-offset-4">
              info@apexium.com.ng
            </a>
          </p>
        </div>
      </main>
    </div>
  );
}
