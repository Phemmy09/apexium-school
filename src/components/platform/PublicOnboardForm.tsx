'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { TurnstileWidget } from '@/components/security/TurnstileWidget';
import {
  SUBSCRIPTION_TIERS,
  type BillingCycle,
  type PaidTierId,
} from '@/lib/billing/pricing';
import {
  formatRegionalAmount,
  formatRegionalTierPrice,
  getRegionProfileByCountry,
  inferCountryFromTimezone,
  SELECTABLE_REGIONS,
  type VisitorRegionProfile,
} from '@/lib/geo/region';

const PAID_TIER_IDS: PaidTierId[] = ['starter', 'growth', 'prestige'];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 48);
}

const INPUT_CLASS =
  'w-full min-w-0 border border-[#CFC8BC] bg-white px-3.5 py-2.5 text-sm text-[#1D2430] placeholder:text-[#8A93A0] focus:border-[#132238] focus:outline-none';

export function PublicOnboardForm({
  platformDomain,
  initialRegion,
  initialTier = 'starter',
  initialCycle = 'monthly',
  hasExplicitTier = false,
}: {
  platformDomain: string;
  initialRegion: VisitorRegionProfile;
  initialTier?: PaidTierId;
  initialCycle?: BillingCycle;
  hasExplicitTier?: boolean;
}) {
  const [selectedTier, setSelectedTier] = useState<PaidTierId>(initialTier);
  const [cycle, setCycle] = useState<BillingCycle>(initialCycle);
  const [activeRegion, setActiveRegion] = useState<VisitorRegionProfile>(initialRegion);
  const [userPickedRegion, setUserPickedRegion] = useState(false);

  const [schoolName, setSchoolName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [preset, setPreset] = useState<'unified' | 'primary' | 'secondary'>('unified');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileKey, setTurnstileKey] = useState(0);
  const [result, setResult] = useState<{
    name: string;
    slug: string;
    websiteUrl: string;
    portalUrl: string;
    adminUrl: string;
    ownerEmail: string;
    tierName: string;
    billingCycle: string;
    aiCreditsGranted: number;
    currencyCode: string;
    postTrialPriceLabel: string;
  } | null>(null);

  useEffect(() => {
    if (userPickedRegion || initialRegion.detectedVia !== 'fallback') return;
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const inferred = inferCountryFromTimezone(tz);
      if (inferred && inferred !== initialRegion.countryCode) {
        const refined = getRegionProfileByCountry(inferred, {
          timezone: tz,
          detectedVia: 'fallback',
        });
        const id = window.setTimeout(() => setActiveRegion(refined), 0);
        return () => window.clearTimeout(id);
      }
    } catch {
      // Ignore timezone lookup failure.
    }
    return undefined;
  }, [initialRegion.countryCode, initialRegion.detectedVia, userPickedRegion]);

  const activeTierSpec = SUBSCRIPTION_TIERS[selectedTier];
  const localizedPrice = formatRegionalTierPrice(activeRegion, selectedTier, cycle);
  const isCustomIntlDetected =
    activeRegion.profileId === 'INTL' &&
    activeRegion.countryCode !== 'ZZ' &&
    !SELECTABLE_REGIONS.some((r) => r.countryCode === activeRegion.countryCode);

  const presetsList = [
    { id: 'unified' as const, ...activeRegion.presets.unified },
    { id: 'primary' as const, ...activeRegion.presets.primary },
    { id: 'secondary' as const, ...activeRegion.presets.secondary },
  ];

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setErrorMsg('');
    setSubmitting(true);

    const fd = new FormData(form);
    const pwd = String(fd.get('owner_password') ?? '');
    const confirm = String(fd.get('confirm_password') ?? '');
    if (pwd !== confirm) {
      setErrorMsg('Owner passwords do not match.');
      setSubmitting(false);
      return;
    }

    const ownerEmail = String(fd.get('leadership_email') ?? '').trim();

    try {
      const res = await fetch('/api/onboard-school', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: schoolName.trim(),
          secondary_name: String(fd.get('secondary_name') ?? '').trim(),
          slug: slug.trim().toLowerCase(),
          motto: String(fd.get('motto') ?? '').trim() || 'Excellence & Character',
          campus_address: String(fd.get('campus_address') ?? '').trim(),
          contact_email: String(fd.get('contact_email') ?? '').trim(),
          phone_primary: String(fd.get('phone_primary') ?? '').trim(),
          whatsapp_number: String(fd.get('whatsapp_number') ?? '').trim(),
          preset,
          tier_id: selectedTier,
          billing_cycle: cycle,
          country_code: activeRegion.countryCode,
          currency_code: activeRegion.currency,
          timezone: activeRegion.timezone,
          owner_name: String(fd.get('owner_name') ?? '').trim(),
          owner_date_of_birth: String(fd.get('owner_date_of_birth') ?? '').trim(),
          leadership_email: ownerEmail,
          owner_password: pwd,
          honeypot: String(fd.get('company_fax') ?? ''),
          turnstile_token: turnstileToken || String(fd.get('cf-turnstile-response') ?? ''),
        }),
      });

      const json = (await res.json()) as {
        ok: boolean;
        data?: {
          name: string;
          slug: string;
          websiteUrl: string;
          portalUrl: string;
          adminUrl: string;
          tierName?: string;
          billingCycle?: string;
          aiCreditsGranted?: number;
          currencyCode?: string;
          postTrialPriceLabel?: string;
        };
        error?: { message: string };
      };

      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Could not establish school workspace.');
      }

      form.reset();
      setTurnstileToken('');
      setTurnstileKey((k) => k + 1);
      setResult({
        name: json.data.name,
        slug: json.data.slug,
        websiteUrl: json.data.websiteUrl,
        portalUrl: json.data.portalUrl,
        adminUrl: json.data.adminUrl,
        ownerEmail,
        tierName: json.data.tierName || activeTierSpec.name,
        billingCycle: json.data.billingCycle || cycle,
        aiCreditsGranted: json.data.aiCreditsGranted ?? (activeTierSpec.aiCredits ?? 500),
        currencyCode: json.data.currencyCode || activeRegion.currency,
        postTrialPriceLabel:
          json.data.postTrialPriceLabel ||
          `${localizedPrice}/${cycle === 'annual' ? 'year' : 'month'}`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <div className="bg-white border border-[#DDD7CC] p-6 sm:p-10 space-y-8 text-[#1D2430] overflow-hidden">
        <div className="space-y-3 border-b border-[#DDD7CC] pb-6">
          <div className="h-px w-10 bg-[#9E2A4B]" />
          <p className="text-[10px] uppercase tracking-[0.22em] text-[#9E2A4B]">
            {result.tierName} Plan ({result.billingCycle}) &middot; 90-Day Trial Active
          </p>
          <h2 className="font-serif font-normal text-3xl sm:text-4xl text-[#132238]">
            {result.name} Is Now Established
          </h2>
          <p className="text-sm text-[#4F5A69] leading-relaxed">
            Confirmation and access instructions have been sent to{' '}
            <strong className="text-[#1D2430] break-all">{result.ownerEmail}</strong>.
          </p>
        </div>

        <dl className="grid gap-6 sm:grid-cols-3 text-sm">
          <div>
            <dt className="text-[10px] uppercase tracking-[0.18em] text-[#7A8390]">Selected Plan</dt>
            <dd className="font-serif text-xl text-[#132238] mt-1">
              {result.tierName} ({result.billingCycle})
            </dd>
          </div>
          <div>
            <dt className="text-[10px] uppercase tracking-[0.18em] text-[#7A8390]">
              Preparation Allowance
            </dt>
            <dd className="font-serif text-xl text-[#132238] mt-1">
              {result.aiCreditsGranted.toLocaleString()} units
            </dd>
          </div>
          <div>
            <dt className="text-[10px] uppercase tracking-[0.18em] text-[#7A8390]">
              After 90-Day Trial
            </dt>
            <dd className="font-serif text-xl text-[#132238] mt-1">
              {result.postTrialPriceLabel} ({result.currencyCode})
            </dd>
          </div>
        </dl>

        <div className="grid gap-4 sm:grid-cols-3 pt-2">
          <Link
            href={`/s/${result.slug}`}
            className="bg-[#132238] text-white p-5 space-y-1.5 hover:bg-[#1E3354] transition-colors min-w-0"
          >
            <span className="block text-[10px] uppercase tracking-[0.18em] text-[#E6D6B8]">
              Public Site
            </span>
            <span className="block font-serif text-xl">School Website</span>
            <span className="block text-xs text-white/70 break-all">/s/{result.slug}</span>
          </Link>
          <Link
            href={`/s/${result.slug}/portal`}
            className="border border-[#132238] text-[#132238] p-5 space-y-1.5 hover:bg-[#F6F4EF] transition-colors min-w-0"
          >
            <span className="block text-[10px] uppercase tracking-[0.18em] text-[#9E2A4B]">
              Families
            </span>
            <span className="block font-serif text-xl">Parent Portal</span>
            <span className="block text-xs text-[#4F5A69] break-all">/s/{result.slug}/portal</span>
          </Link>
          <Link
            href="/admin"
            className="border border-[#DDD7CC] bg-[#F6F4EF] text-[#132238] p-5 space-y-1.5 hover:border-[#132238] transition-colors min-w-0"
          >
            <span className="block text-[10px] uppercase tracking-[0.18em] text-[#7A8390]">
              Office
            </span>
            <span className="block font-serif text-xl">Staff Dashboard</span>
            <span className="block text-xs text-[#4F5A69]">Manage crest, fees &amp; staff</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#DDD7CC] p-5 sm:p-10 space-y-10 text-[#1D2430] overflow-hidden">
      {/* Plan Selection */}
      <div className="space-y-5 border-b border-[#DDD7CC] pb-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[10px] uppercase tracking-[0.22em] text-[#9E2A4B]">
              {hasExplicitTier ? 'Selected Plan' : 'Choose a Plan'}
            </p>
            <h2 className="font-serif font-normal text-2xl sm:text-3xl text-[#132238]">
              {activeTierSpec.name} &mdash; {localizedPrice}/{cycle === 'annual' ? 'year' : 'month'} after trial
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Country and currency"
              value={
                isCustomIntlDetected
                  ? activeRegion.countryCode
                  : activeRegion.profileId === 'INTL'
                    ? 'ZZ'
                    : activeRegion.profileId
              }
              onChange={(e) => {
                setUserPickedRegion(true);
                setActiveRegion(
                  getRegionProfileByCountry(e.target.value, { detectedVia: 'override' })
                );
              }}
              className="border border-[#CFC8BC] bg-white px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-[#1D2430] outline-none cursor-pointer"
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
                className={`px-3 py-2 cursor-pointer transition-colors ${
                  cycle === 'monthly' ? 'bg-[#132238] text-white' : 'bg-white text-[#4F5A69]'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setCycle('annual')}
                className={`px-3 py-2 cursor-pointer transition-colors ${
                  cycle === 'annual' ? 'bg-[#132238] text-white' : 'bg-white text-[#4F5A69]'
                }`}
              >
                Annual
              </button>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {PAID_TIER_IDS.map((tId) => {
            const spec = SUBSCRIPTION_TIERS[tId];
            const isSelected = selectedTier === tId;
            return (
              <button
                key={tId}
                type="button"
                onClick={() => setSelectedTier(tId)}
                className={`text-left border p-4 transition-colors cursor-pointer min-w-0 ${
                  isSelected
                    ? 'border-[#132238] bg-[#132238] text-white'
                    : 'border-[#DDD7CC] bg-[#F6F4EF]/60 text-[#1D2430] hover:border-[#132238]'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-serif text-xl">{spec.name}</span>
                  <span
                    className={`text-[10px] uppercase tracking-[0.16em] ${
                      isSelected ? 'text-[#E6D6B8]' : 'text-[#7A8390]'
                    }`}
                  >
                    {isSelected ? 'Selected' : ''}
                  </span>
                </div>
                <div className="font-serif text-2xl mt-1">
                  {formatRegionalTierPrice(activeRegion, tId, cycle)}
                  <span
                    className={`font-sans text-[11px] ml-1 ${
                      isSelected ? 'text-white/70' : 'text-[#7A8390]'
                    }`}
                  >
                    /{cycle === 'annual' ? 'yr' : 'mo'}
                  </span>
                </div>
                <div
                  className={`text-[11px] mt-1 ${
                    isSelected ? 'text-white/75' : 'text-[#4F5A69]'
                  }`}
                >
                  Up to {spec.maxStudents?.toLocaleString()} pupils &middot; {spec.maxCampuses}{' '}
                  campus(es)
                </div>
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[#4F5A69]">
          <strong className="text-[#132238]">
            {formatRegionalAmount(0, activeRegion.currency)} due today.
          </strong>{' '}
          Complimentary for 90 days; includes up to {activeTierSpec.maxStudents?.toLocaleString()}{' '}
          students, {activeTierSpec.maxTeachers} staff, {activeTierSpec.maxCampuses} campus(es),
          and {(activeTierSpec.aiCredits ?? 0).toLocaleString()} monthly preparation units.
          {selectedTier === 'prestige' ? ' White-label branding is included.' : ''}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-9">
        <input type="text" name="company_fax" className="hidden" tabIndex={-1} autoComplete="off" />

        {/* Section 1 */}
        <div className="space-y-5">
          <h3 className="text-[11px] uppercase tracking-[0.2em] text-[#9E2A4B] font-semibold">
            1. School Details
          </h3>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2 min-w-0">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                School Name *
              </label>
              <input
                name="name"
                value={schoolName}
                onChange={(e) => {
                  const val = e.target.value;
                  setSchoolName(val);
                  if (!slugEdited) setSlug(slugify(val));
                }}
                placeholder={activeRegion.placeholders.schoolName}
                className={INPUT_CLASS}
                required
              />
            </div>

            <div className="min-w-0">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                College / Secondary Name (Optional)
              </label>
              <input
                name="secondary_name"
                placeholder={activeRegion.placeholders.collegeName}
                className={INPUT_CLASS}
              />
            </div>

            <div className="min-w-0">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                School Motto
              </label>
              <input
                name="motto"
                placeholder="e.g., Knowledge & Integrity"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2 min-w-0">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                School Web Address *
              </label>
              <div className="flex flex-col sm:flex-row sm:items-center border border-[#CFC8BC] bg-white min-w-0 focus-within:border-[#132238]">
                <span className="bg-[#F6F4EF] px-3.5 py-2 sm:py-2.5 text-xs text-[#4F5A69] border-b sm:border-b-0 sm:border-r border-[#CFC8BC] truncate">
                  https://{platformDomain}/s/
                </span>
                <input
                  name="slug"
                  value={slug}
                  onChange={(e) => {
                    setSlugEdited(true);
                    setSlug(slugify(e.target.value));
                  }}
                  placeholder="royal-crest"
                  className="w-full min-w-0 flex-1 bg-white px-3.5 py-2.5 text-sm font-mono text-[#1D2430] placeholder:text-[#8A93A0] outline-none"
                  required
                />
              </div>
            </div>

            <div className="sm:col-span-2 min-w-0">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                Campus Address *
              </label>
              <input
                name="campus_address"
                placeholder={activeRegion.placeholders.campusAddress}
                className={INPUT_CLASS}
                required
              />
            </div>

            <div className="min-w-0">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                Official School Email *
              </label>
              <input
                type="email"
                name="contact_email"
                placeholder="info@yourschool.com"
                className={INPUT_CLASS}
                required
              />
            </div>

            <div className="min-w-0">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                Telephone Number *
              </label>
              <input
                name="phone_primary"
                placeholder={activeRegion.placeholders.phone}
                className={INPUT_CLASS}
                required
              />
            </div>

            <div className="sm:col-span-2 min-w-0">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                WhatsApp Number (Optional)
              </label>
              <input
                name="whatsapp_number"
                placeholder="Defaults to telephone number if left blank"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        {/* Section 2 */}
        <div className="space-y-4">
          <h3 className="text-[11px] uppercase tracking-[0.2em] text-[#9E2A4B] font-semibold">
            2. Academic Structure
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {presetsList.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreset(item.id)}
                className={`text-left border p-4 transition-colors cursor-pointer min-w-0 ${
                  preset === item.id
                    ? 'border-[#132238] bg-[#F6F4EF]'
                    : 'border-[#DDD7CC] bg-white hover:border-[#132238]/60'
                }`}
              >
                <div className="font-serif text-lg text-[#132238] leading-snug">{item.title}</div>
                <p className="text-xs text-[#4F5A69] mt-1.5 leading-relaxed">{item.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Section 3 */}
        <div className="space-y-5">
          <h3 className="text-[11px] uppercase tracking-[0.2em] text-[#9E2A4B] font-semibold">
            3. Administrator Account
          </h3>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                Head / Proprietor Name *
              </label>
              <input
                name="owner_name"
                placeholder={activeRegion.placeholders.ownerName}
                className={INPUT_CLASS}
                required
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                Administrator Email *
              </label>
              <input
                type="email"
                name="leadership_email"
                placeholder="owner@yourschool.com"
                className={INPUT_CLASS}
                required
              />
            </div>
            <div className="min-w-0 sm:col-span-2">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                Head / Proprietor Date of Birth (for school birthday wishes)
              </label>
              <input
                type="date"
                name="owner_date_of_birth"
                className={INPUT_CLASS}
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                Password (min. 8 characters) *
              </label>
              <input
                type="password"
                name="owner_password"
                minLength={8}
                className={INPUT_CLASS}
                required
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                Confirm Password *
              </label>
              <input
                type="password"
                name="confirm_password"
                minLength={8}
                className={INPUT_CLASS}
                required
              />
            </div>
          </div>
        </div>

        <p className="text-xs text-[#4F5A69] border-t border-[#DDD7CC] pt-5 leading-relaxed">
          {activeRegion.complianceLabel}. Your school records remain strictly isolated. Default
          timezone: <span className="font-mono">{activeRegion.timezone}</span>.
        </p>

        <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileKey} />

        {errorMsg && (
          <div className="border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full bg-[#132238] px-7 py-4 text-[11px] uppercase tracking-[0.18em] font-semibold text-white hover:bg-[#1E3354] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {submitting
            ? 'Establishing School Workspace...'
            : `Register on ${activeTierSpec.name} Plan`}
        </button>
      </form>
    </div>
  );
}
