'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Globe,
  Globe2,
  LayoutDashboard,
  GraduationCap,
  ArrowRight,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
  'w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-400/30';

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
        throw new Error(json.error?.message || 'Could not launch school workspace.');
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
      setErrorMsg(err instanceof Error ? err.message : 'Onboarding failed.');
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <Card className="border-emerald-400/50 bg-emerald-50 text-slate-900 p-5 sm:p-8 space-y-6 overflow-hidden">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-2xl bg-emerald-600 text-white grid place-items-center shrink-0">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <Badge variant="emerald">
              {result.tierName} Plan ({result.billingCycle}) • 90-Day Free Trial Active
            </Badge>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-slate-950 mt-2">
              {result.name} Is Now Live!
            </h2>
            <p className="text-sm text-slate-700 mt-1">
              A welcome email with your live URLs and setup guide has been sent to{' '}
              <strong className="break-all">{result.ownerEmail}</strong>.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-emerald-300 bg-white p-4 grid gap-3 sm:grid-cols-3 text-xs">
          <div>
            <div className="text-slate-500 font-medium">Selected Plan</div>
            <div className="font-bold text-slate-950 mt-0.5">
              {result.tierName} ({result.billingCycle})
            </div>
          </div>
          <div>
            <div className="text-slate-500 font-medium">AI Credits Provisioned</div>
            <div className="font-bold text-amber-800 mt-0.5 inline-flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5" /> {result.aiCreditsGranted.toLocaleString()} credits
            </div>
          </div>
          <div>
            <div className="text-slate-500 font-medium">After 90-Day Free Trial</div>
            <div className="font-bold text-slate-950 mt-0.5">
              {result.postTrialPriceLabel} ({result.currencyCode})
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Link
            href={`/s/${result.slug}`}
            className="rounded-xl bg-slate-950 text-white p-4 space-y-2 hover:bg-slate-800 transition min-w-0"
          >
            <Globe className="h-5 w-5 text-amber-300" />
            <div className="font-bold text-sm">Public School Website</div>
            <div className="text-xs text-slate-300 break-all">/s/{result.slug}</div>
          </Link>
          <Link
            href={`/s/${result.slug}/portal`}
            className="rounded-xl bg-white border border-slate-300 text-slate-900 p-4 space-y-2 hover:border-amber-500 transition min-w-0"
          >
            <GraduationCap className="h-5 w-5 text-emerald-700" />
            <div className="font-bold text-sm">Parent &amp; Student Portal</div>
            <div className="text-xs text-slate-600 break-all">/s/{result.slug}/portal</div>
          </Link>
          <Link
            href="/admin"
            className="rounded-xl bg-amber-400 text-slate-950 p-4 space-y-2 hover:bg-amber-300 transition min-w-0"
          >
            <LayoutDashboard className="h-5 w-5" />
            <div className="font-bold text-sm">Staff Admin Dashboard</div>
            <div className="text-xs text-slate-900">Sign in to customize logo, fees &amp; classes</div>
          </Link>
        </div>

        <p className="text-xs text-slate-600">
          Next steps inside <strong>Staff Admin → Control Panel</strong>: upload your school logo,
          official stamp &amp; signature, update termly tuition fees, add staff accounts, and publish
          your first daily notice.
        </p>
      </Card>
    );
  }

  return (
    <Card className="p-5 sm:p-8 space-y-6 text-slate-900 overflow-hidden">
      <div className="space-y-1.5">
        <Badge variant="gold">
          {hasExplicitTier
            ? `Selected: ${activeTierSpec.name} Plan • 90 Days Free`
            : '90 Days (3 Months) Free • Full Feature Access'}
        </Badge>
        <h2 className="font-serif text-2xl sm:text-3xl font-bold text-slate-950">
          Launch Your School Website &amp; Digital Portal
        </h2>
        <p className="text-sm text-slate-600">
          Explore every single tool free for <strong>90 days</strong> (no card required). Prices
          are localized for <strong>{activeRegion.countryName}</strong> ({activeRegion.currencySymbol}{' '}
          {activeRegion.currency}) and you can switch plan or location anytime.
        </p>
      </div>

      {/* Personalized Plan & Region Selector */}
      <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-900">
            Your Personalized Plan
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900">
              <Globe2 className="h-3.5 w-3.5 text-amber-700 shrink-0" />
              <span className="sr-only">Country and Currency</span>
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
                className="bg-white text-xs font-semibold text-slate-900 outline-none cursor-pointer"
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
            </label>
            <div className="inline-flex rounded-lg border border-amber-300 bg-white p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setCycle('monthly')}
                className={`rounded-md px-2.5 py-1 cursor-pointer transition ${
                  cycle === 'monthly' ? 'bg-slate-950 text-amber-300' : 'text-slate-700'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setCycle('annual')}
                className={`rounded-md px-2.5 py-1 cursor-pointer transition ${
                  cycle === 'annual' ? 'bg-slate-950 text-amber-300' : 'text-slate-700'
                }`}
              >
                Annual (Save 2 mo)
              </button>
            </div>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3">
          {PAID_TIER_IDS.map((tId) => {
            const spec = SUBSCRIPTION_TIERS[tId];
            const isSelected = selectedTier === tId;
            return (
              <button
                key={tId}
                type="button"
                onClick={() => setSelectedTier(tId)}
                className={`text-left rounded-xl border p-3 transition cursor-pointer min-w-0 ${
                  isSelected
                    ? 'border-amber-600 bg-white ring-2 ring-amber-400/60 shadow-sm'
                    : 'border-amber-200 bg-white/70 hover:border-amber-400'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-sm text-slate-950">{spec.name}</span>
                  {isSelected && (
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                      Selected
                    </span>
                  )}
                </div>
                <div className="font-serif text-xl font-bold text-slate-950 mt-1">
                  {formatRegionalTierPrice(activeRegion, tId, cycle)}
                  <span className="font-sans text-[11px] font-normal text-slate-600">
                    /{cycle === 'annual' ? 'yr' : 'mo'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  Up to {spec.maxStudents?.toLocaleString()} students •{' '}
                  {(spec.aiCredits ?? 0).toLocaleString()} AI credits
                </div>
              </button>
            );
          })}
        </div>

        <div className="rounded-xl bg-white border border-amber-200 px-3.5 py-2.5 text-xs text-slate-800 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>{formatRegionalAmount(0, activeRegion.currency)} due today</strong> — 90 days
              free full-access trial, then <strong>{localizedPrice}/{cycle === 'annual' ? 'year' : 'month'}</strong>{' '}
              (switch or cancel anytime).
            </span>
            {selectedTier === 'prestige' && (
              <Badge variant="emerald">Full White-Label Included</Badge>
            )}
          </div>
          <p className="text-[11px] text-slate-600">
            Includes up to {activeTierSpec.maxStudents?.toLocaleString()} students,{' '}
            {activeTierSpec.maxTeachers} staff, {activeTierSpec.maxCampuses} campus(es), and{' '}
            {(activeTierSpec.aiCredits ?? 0).toLocaleString()} Agentic AI credits provisioned
            immediately.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <input type="text" name="company_fax" className="hidden" tabIndex={-1} autoComplete="off" />

        {/* Step 1: School Identity */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800">
            1. School Profile
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2 min-w-0">
              <label className="block text-xs font-semibold text-slate-800 mb-1">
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
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Secondary / College Name (Optional)
              </label>
              <input
                name="secondary_name"
                placeholder={activeRegion.placeholders.collegeName}
                className={INPUT_CLASS}
              />
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                School Motto
              </label>
              <input
                name="motto"
                placeholder="e.g., Knowledge & Integrity"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2 min-w-0">
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Your School Web Address *
              </label>
              <div className="flex flex-col sm:flex-row sm:items-center rounded-lg border border-slate-300 overflow-hidden bg-white min-w-0 focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-400/30">
                <span className="bg-slate-100 px-3 py-2 sm:py-2.5 text-xs text-slate-600 border-b sm:border-b-0 sm:border-r border-slate-300 truncate">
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
                  className="w-full min-w-0 flex-1 bg-white px-3 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 outline-none"
                  required
                />
              </div>
            </div>

            <div className="sm:col-span-2 min-w-0">
              <label className="block text-xs font-semibold text-slate-800 mb-1">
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
              <label className="block text-xs font-semibold text-slate-800 mb-1">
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
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                School Phone Number *
              </label>
              <input
                name="phone_primary"
                placeholder={activeRegion.placeholders.phone}
                className={INPUT_CLASS}
                required
              />
            </div>

            <div className="sm:col-span-2 min-w-0">
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                WhatsApp Number for Parents (Optional)
              </label>
              <input
                name="whatsapp_number"
                placeholder="Defaults to school phone if left blank"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        {/* Step 2: Campus Preset */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800">
            2. Choose Your School Structure
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {presetsList.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreset(item.id)}
                className={`text-left rounded-xl border p-4 transition cursor-pointer min-w-0 ${
                  preset === item.id
                    ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-400/40'
                    : 'border-slate-200 bg-white hover:border-amber-300'
                }`}
              >
                <div className="font-bold text-sm text-slate-950">{item.title}</div>
                <p className="text-xs text-slate-600 mt-1">{item.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Step 3: Owner Account */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800">
            3. School Owner / Admin Login
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Owner / Principal Name *
              </label>
              <input
                name="owner_name"
                placeholder={activeRegion.placeholders.ownerName}
                className={INPUT_CLASS}
                required
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Owner Email Address *
              </label>
              <input
                type="email"
                name="leadership_email"
                placeholder="owner@yourschool.com"
                className={INPUT_CLASS}
                required
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Admin Password (min 8 chars) *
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
              <label className="block text-xs font-semibold text-slate-800 mb-1">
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

        <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600 flex items-start gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
          <span>
            <strong>{activeRegion.complianceLabel}:</strong> Your school receives an isolated
            database tenant. Timezone defaults to <code>{activeRegion.timezone}</code>.
          </span>
        </div>

        <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileKey} />

        {errorMsg && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {errorMsg}
          </div>
        )}

        <Button type="submit" disabled={submitting} className="w-full py-3.5 text-sm font-bold">
          {submitting
            ? 'Provisioning Your School Workspace...'
            : `Create & Launch on ${activeTierSpec.name} (90 Days Free)`}
          {!submitting && <ArrowRight className="h-4 w-4 ml-1" />}
        </Button>
      </form>
    </Card>
  );
}
