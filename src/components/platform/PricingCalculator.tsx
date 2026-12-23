'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Globe2, Mail, MessageCircle, Sparkles } from 'lucide-react';
import {
  ORDERED_TIER_IDS,
  SUBSCRIPTION_TIERS,
  type BillingCycle,
} from '@/lib/billing/pricing';
import {
  formatRegionalAmount,
  formatRegionalTierPrice,
  getRegionProfileByCountry,
  SELECTABLE_REGIONS,
  inferCountryFromTimezone,
  type VisitorRegionProfile,
} from '@/lib/geo/region';
import { Badge } from '@/components/ui/badge';

export function PricingCalculator({
  initialRegion,
}: {
  initialRegion: VisitorRegionProfile;
}) {
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [activeRegion, setActiveRegion] = useState<VisitorRegionProfile>(initialRegion);
  const [userPickedRegion, setUserPickedRegion] = useState(false);

  // If server fell back without an edge geo header (e.g., local dev), refine using browser timezone.
  useEffect(() => {
    if (userPickedRegion || initialRegion.detectedVia !== 'fallback') return;
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const inferredCountry = inferCountryFromTimezone(tz);
      if (inferredCountry && inferredCountry !== initialRegion.countryCode) {
        const refined = getRegionProfileByCountry(inferredCountry, {
          timezone: tz,
          detectedVia: 'fallback',
        });
        const id = window.setTimeout(() => setActiveRegion(refined), 0);
        return () => window.clearTimeout(id);
      }
    } catch {
      // Ignore browser timezone lookup errors.
    }
    return undefined;
  }, [initialRegion.countryCode, initialRegion.detectedVia, userPickedRegion]);

  function handleRegionSelect(countryCode: string) {
    setUserPickedRegion(true);
    setActiveRegion(getRegionProfileByCountry(countryCode, { detectedVia: 'override' }));
  }

  const isCustomIntlDetected =
    activeRegion.profileId === 'INTL' &&
    activeRegion.countryCode !== 'ZZ' &&
    !SELECTABLE_REGIONS.some((r) => r.countryCode === activeRegion.countryCode);

  const locationLabel = activeRegion.city
    ? `${activeRegion.city}, ${activeRegion.countryName}`
    : activeRegion.countryName;

  const customWhatsappUrl = `https://wa.me/14245460129?text=${encodeURIComponent(
    `Hello Apexium School OS, I am inquiring from ${activeRegion.countryName} (${activeRegion.currency}) about a Custom Build for my school group.`
  )}`;

  return (
    <section id="pricing" className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <Badge variant="gold" className="bg-amber-400/15 text-amber-300 border-amber-400/40">
            90-Day Free Full-Access Trial • 4 Transparent Tiers
          </Badge>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-white">
            World-Class School OS Pricing That Grows With You
          </h2>
          <p className="text-sm text-slate-300">
            Every school enjoys <strong>all features free for 3 months (90 days)</strong> with no
            card required. Prices below are automatically localized for{' '}
            <strong className="text-amber-300">
              {locationLabel} ({activeRegion.currencySymbol} {activeRegion.currency})
            </strong>{' '}
            — switch location anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-slate-900 px-3 py-2 text-xs font-bold text-amber-200">
            <Globe2 className="h-3.5 w-3.5 text-amber-300 shrink-0" />
            <span className="sr-only">Select country and currency</span>
            <select
              aria-label="Select location and currency"
              value={isCustomIntlDetected ? activeRegion.countryCode : activeRegion.profileId === 'INTL' ? 'ZZ' : activeRegion.profileId}
              onChange={(e) => handleRegionSelect(e.target.value)}
              className="bg-slate-900 text-xs font-bold text-amber-200 outline-none cursor-pointer"
            >
              {isCustomIntlDetected && (
                <option value={activeRegion.countryCode} className="bg-slate-900 text-white">
                  {activeRegion.countryName} ({activeRegion.currencySymbol} {activeRegion.currency})
                </option>
              )}
              {SELECTABLE_REGIONS.map((reg) => (
                <option key={reg.profileId} value={reg.countryCode} className="bg-slate-900 text-white">
                  {reg.label} ({reg.currency})
                </option>
              ))}
            </select>
          </label>
          <div className="inline-flex rounded-xl border border-amber-400/40 bg-slate-900 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setCycle('monthly')}
              className={`rounded-lg px-4 py-2 cursor-pointer transition ${
                cycle === 'monthly' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setCycle('annual')}
              className={`rounded-lg px-4 py-2 cursor-pointer transition ${
                cycle === 'annual' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Annual (2 Months Free)
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4 items-stretch">
        {ORDERED_TIER_IDS.map((tierId) => {
          const tier = SUBSCRIPTION_TIERS[tierId];
          const isCustom = tierId === 'custom';

          return (
            <div
              key={tier.id}
              className={`flex flex-col rounded-2xl border p-6 space-y-5 transition ${
                tier.popular
                  ? 'border-amber-400 bg-gradient-to-b from-amber-500/15 via-slate-900 to-slate-950 shadow-xl ring-1 ring-amber-400/40'
                  : 'border-white/15 bg-slate-900/80 hover:border-amber-400/40'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge
                    variant="gold"
                    className={
                      tier.popular
                        ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                        : 'bg-white/10 text-amber-300 border-white/15'
                    }
                  >
                    {tier.badge}
                  </Badge>
                  {!isCustom && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                      90 Days Free
                    </span>
                  )}
                </div>
                <h3 className="font-serif text-2xl font-bold text-white">{tier.name}</h3>
                <p className="text-xs text-slate-300 min-h-[34px]">{tier.tagline}</p>
              </div>

              <div className="border-y border-white/10 py-4">
                {isCustom ? (
                  <div>
                    <span className="font-serif text-3xl font-bold text-white">Custom</span>
                    <span className="block text-[11px] text-slate-400 mt-0.5">
                      Tailored quote &amp; SLA for {activeRegion.countryName}
                    </span>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-baseline gap-1">
                      <span className="font-serif text-3xl font-bold text-white">
                        {formatRegionalTierPrice(activeRegion, tierId, cycle)}
                      </span>
                      <span className="text-xs text-slate-400">
                        / {cycle === 'annual' ? 'year' : 'month'}
                      </span>
                    </div>
                    {cycle === 'annual' && (
                      <span className="block text-[11px] text-emerald-400 font-semibold mt-0.5">
                        Save 2 months ({formatRegionalAmount(activeRegion.tierPrices[tierId].monthly * 2, activeRegion.currency)}) every year
                      </span>
                    )}
                    {activeRegion.currency !== 'NGN' && (
                      <span className="block text-[10px] text-slate-400 mt-0.5">
                        Local price for {activeRegion.countryName} • Billed securely via Paystack
                      </span>
                    )}
                    <div className="mt-2 inline-flex items-center gap-1 text-[11px] text-amber-300 font-medium">
                      <Sparkles className="h-3 w-3" />{' '}
                      {(tier.aiCredits ?? 0).toLocaleString()} AI credits / month
                    </div>
                  </div>
                )}
              </div>

              <ul className="space-y-2.5 text-xs text-slate-200 flex-1">
                {tier.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              {isCustom ? (
                <div className="space-y-2 pt-2">
                  <a
                    href={customWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 transition"
                  >
                    <MessageCircle className="h-4 w-4" /> Chat on WhatsApp
                  </a>
                  <a
                    href={`mailto:info@apexium.com.ng?subject=${encodeURIComponent(`Apexium Custom Build Inquiry (${activeRegion.countryName})`)}`}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-white/10 transition"
                  >
                    <Mail className="h-3.5 w-3.5" /> Email Sales
                  </a>
                </div>
              ) : (
                <Link
                  href={`/onboard?tier=${tier.id}&cycle=${cycle}&country=${encodeURIComponent(activeRegion.countryCode)}`}
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-xs font-bold transition ${
                    tier.popular
                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                      : 'border border-amber-400/40 bg-white/5 text-amber-200 hover:bg-white/15'
                  }`}
                >
                  Start Free on {tier.name} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
