import Link from 'next/link';
import { headers } from 'next/headers';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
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
    <div className="min-h-screen bg-[#0D1017] text-slate-100 py-8 px-4 sm:py-16">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-300 hover:text-amber-200"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Apexium Home
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
            <ShieldCheck className="h-4 w-4 shrink-0" /> {region.countryName} • {region.complianceLabel}
          </span>
        </div>

        <PublicOnboardForm
          platformDomain={domain}
          initialRegion={region}
          initialTier={initialTier}
          initialCycle={initialCycle}
          hasExplicitTier={hasExplicitTier}
        />

        <div className="text-center text-xs text-slate-400 space-y-1.5">
          <p>
            Already have an account?{' '}
            <Link href="/admin" className="text-amber-300 font-semibold hover:underline">
              Sign in to your Staff Admin Dashboard
            </Link>
            . Want to see a live campus first?{' '}
            <Link href="/s/golden-triumphant" className="text-amber-300 font-semibold hover:underline">
              Explore Golden Triumphant School
            </Link>
            .
          </p>
          <p>
            Need help onboarding?{' '}
            <a
              href={`https://wa.me/14245460129?text=${encodeURIComponent(
                `Hello Apexium School OS, I would like help onboarding my school from ${region.countryName} (${region.currency}).`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-400 font-semibold hover:underline"
            >
              WhatsApp +1 424 546 0129
            </a>{' '}
            or email{' '}
            <a href="mailto:info@apexium.com.ng" className="text-amber-300 font-semibold hover:underline">
              info@apexium.com.ng
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
