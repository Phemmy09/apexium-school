'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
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

export function PricingCalculator({
  initialRegion,
}: {
  initialRegion: VisitorRegionProfile;
}) {
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [activeRegion, setActiveRegion] = useState<VisitorRegionProfile>(initialRegion);
  const [userPickedRegion, setUserPickedRegion] = useState(false);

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
    `Hello Apexium Schools, I am inquiring from ${activeRegion.countryName} (${activeRegion.currency}) about a bespoke arrangement for our school group.`
  )}`;

  return (
    <div className="space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-8 border-b border-[#DDD7CC] pb-8">
        <div className="space-y-3 max-w-2xl">
          <div className="h-px w-10 bg-[#9E2A4B]" />
          <h2 className="font-serif font-normal text-3xl sm:text-5xl text-[#132238]">
            Fees &amp; Plans
          </h2>
          <p className="text-sm text-[#4F5A69] leading-relaxed">
            Every school begins with a complimentary 90-day trial. Figures are displayed for{' '}
            <span className="text-[#132238] font-semibold">
              {locationLabel} ({activeRegion.currencySymbol} {activeRegion.currency})
            </span>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Select location and currency"
            value={
              isCustomIntlDetected
                ? activeRegion.countryCode
                : activeRegion.profileId === 'INTL'
                  ? 'ZZ'
                  : activeRegion.profileId
            }
            onChange={(e) => handleRegionSelect(e.target.value)}
            className="border border-[#CFC8BC] bg-white px-3 py-2 text-xs text-[#1D2430] uppercase tracking-[0.12em] outline-none cursor-pointer"
          >
            {isCustomIntlDetected && (
              <option value={activeRegion.countryCode}>
                {activeRegion.countryName} ({activeRegion.currency})
              </option>
            )}
            {SELECTABLE_REGIONS.map((reg) => (
              <option key={reg.profileId} value={reg.countryCode}>
                {reg.label} ({reg.currency})
              </option>
            ))}
          </select>

          <div className="inline-flex border border-[#CFC8BC] text-[11px] uppercase tracking-[0.14em]">
            <button
              type="button"
              onClick={() => setCycle('monthly')}
              className={`px-4 py-2 cursor-pointer transition-colors ${
                cycle === 'monthly'
                  ? 'bg-[#132238] text-white'
                  : 'bg-white text-[#4F5A69] hover:text-[#132238]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setCycle('annual')}
              className={`px-4 py-2 cursor-pointer transition-colors ${
                cycle === 'annual'
                  ? 'bg-[#132238] text-white'
                  : 'bg-white text-[#4F5A69] hover:text-[#132238]'
              }`}
            >
              Annual
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4 items-stretch">
        {ORDERED_TIER_IDS.map((tierId) => {
          const tier = SUBSCRIPTION_TIERS[tierId];
          const isCustom = tierId === 'custom';
          const isFeatured = Boolean(tier.popular);

          return (
            <div
              key={tier.id}
              className={`flex flex-col p-7 border ${
                isFeatured
                  ? 'bg-[#132238] border-[#132238] text-white'
                  : 'bg-[#F6F4EF]/50 border-[#DDD7CC] text-[#1D2430]'
              }`}
            >
              <div className="space-y-2 pb-6 border-b border-current/15">
                <p
                  className={`text-[10px] uppercase tracking-[0.2em] ${
                    isFeatured ? 'text-[#E6D6B8]' : 'text-[#9E2A4B]'
                  }`}
                >
                  {tier.badge}
                </p>
                <h3
                  className={`font-serif font-normal text-3xl ${
                    isFeatured ? 'text-white' : 'text-[#132238]'
                  }`}
                >
                  {tier.name}
                </h3>
                <p
                  className={`text-xs leading-relaxed min-h-[38px] ${
                    isFeatured ? 'text-white/75' : 'text-[#4F5A69]'
                  }`}
                >
                  {tier.tagline}
                </p>
              </div>

              <div className="py-6 border-b border-current/15">
                {isCustom ? (
                  <div>
                    <span className="font-serif text-3xl">By Enquiry</span>
                    <span className="block text-[11px] text-[#7A8390] mt-1">
                      Tailored for {activeRegion.countryName}
                    </span>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-serif text-4xl">
                        {formatRegionalTierPrice(activeRegion, tierId, cycle)}
                      </span>
                      <span
                        className={`text-xs ${
                          isFeatured ? 'text-white/70' : 'text-[#7A8390]'
                        }`}
                      >
                        / {cycle === 'annual' ? 'year' : 'month'}
                      </span>
                    </div>
                    <p
                      className={`text-[11px] mt-1.5 ${
                        isFeatured ? 'text-[#E6D6B8]' : 'text-[#4F5A69]'
                      }`}
                    >
                      {cycle === 'annual'
                        ? `Two months complimentary (${formatRegionalAmount(
                            activeRegion.tierPrices[tierId].monthly * 2,
                            activeRegion.currency
                          )} saved)`
                        : '90 days complimentary on registration'}
                    </p>
                  </div>
                )}
              </div>

              <ul
                className={`py-6 space-y-2.5 text-xs leading-relaxed flex-1 ${
                  isFeatured ? 'text-white/85' : 'text-[#4F5A69]'
                }`}
              >
                {tier.highlights.map((item) => (
                  <li key={item} className="flex items-baseline gap-2.5">
                    <span
                      className={`font-serif ${
                        isFeatured ? 'text-[#C4A56A]' : 'text-[#9E2A4B]'
                      }`}
                    >
                      &mdash;
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              {isCustom ? (
                <div className="space-y-2.5 pt-2">
                  <a
                    href={customWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full bg-[#132238] px-4 py-3 text-center text-[11px] uppercase tracking-[0.16em] font-semibold text-white hover:bg-[#1E3354] transition-colors"
                  >
                    WhatsApp Enquiry
                  </a>
                  <a
                    href={`mailto:info@apexium.com.ng?subject=${encodeURIComponent(
                      `Apexium Bespoke School Enquiry (${activeRegion.countryName})`
                    )}`}
                    className="block w-full border border-[#132238] px-4 py-2.5 text-center text-[11px] uppercase tracking-[0.16em] font-semibold text-[#132238] hover:bg-[#132238] hover:text-white transition-colors"
                  >
                    Email Office
                  </a>
                </div>
              ) : (
                <Link
                  href={`/onboard?tier=${tier.id}&cycle=${cycle}&country=${encodeURIComponent(
                    activeRegion.countryCode
                  )}`}
                  className={`block w-full px-4 py-3 text-center text-[11px] uppercase tracking-[0.16em] font-semibold transition-colors ${
                    isFeatured
                      ? 'bg-white text-[#132238] hover:bg-[#F6F4EF]'
                      : 'border border-[#132238] text-[#132238] hover:bg-[#132238] hover:text-white'
                  }`}
                >
                  Select {tier.name}
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
