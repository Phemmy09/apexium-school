'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Mail, MessageCircle, Sparkles } from 'lucide-react';
import {
  ORDERED_TIER_IDS,
  SUBSCRIPTION_TIERS,
  type BillingCycle,
} from '@/lib/billing/pricing';
import { SUPPORTED_CURRENCIES, type CurrencyCode } from '@/lib/format';
import { Badge } from '@/components/ui/badge';

export function PricingCalculator() {
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [currency, setCurrency] = useState<CurrencyCode>('NGN');

  function formatDisplay(ngnAmount: number): string {
    const spec = SUPPORTED_CURRENCIES[currency];
    if (currency === 'NGN') return `₦${ngnAmount.toLocaleString()}`;
    const converted = ngnAmount * spec.rateFromNgn;
    return `${spec.symbol}${converted.toLocaleString(undefined, { maximumFractionDigits: converted < 10 ? 2 : 0 })}`;
  }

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
            card required. Afterwards, pick the tier that fits your students, staff, campuses, and
            Agentic AI credits — with automatic Paystack billing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select display currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            className="rounded-xl border border-amber-400/40 bg-slate-900 px-3 py-2.5 text-xs font-bold text-amber-200 cursor-pointer"
          >
            {(Object.keys(SUPPORTED_CURRENCIES) as CurrencyCode[]).map((code) => (
              <option key={code} value={code}>
                {SUPPORTED_CURRENCIES[code].symbol} {code}
              </option>
            ))}
          </select>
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
          const isCustom = tier.monthlyNaira === null;
          const displayPrice =
            cycle === 'annual' ? tier.annualNaira : tier.monthlyNaira;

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
                      Tailored quote &amp; SLA for your group
                    </span>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-baseline gap-1">
                      <span className="font-serif text-3xl font-bold text-white">
                        {formatDisplay(displayPrice ?? 0)}
                      </span>
                      <span className="text-xs text-slate-400">
                        / {cycle === 'annual' ? 'year' : 'month'}
                      </span>
                    </div>
                    {cycle === 'annual' && (
                      <span className="block text-[11px] text-emerald-400 font-semibold mt-0.5">
                        Save {formatDisplay((tier.monthlyNaira ?? 0) * 2)} every year
                      </span>
                    )}
                    {currency !== 'NGN' && (
                      <span className="block text-[10px] text-slate-400 mt-0.5">
                        ≈ ₦{(displayPrice ?? 0).toLocaleString()} NGN billed via Paystack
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
                    href="https://wa.me/14245460129?text=Hello%20Apexium%20School%20OS%2C%20I%20am%20interested%20in%20a%20Custom%20Build%20for%20my%20school%20group."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 transition"
                  >
                    <MessageCircle className="h-4 w-4" /> Chat on WhatsApp
                  </a>
                  <a
                    href="mailto:info@apexium.com.ng?subject=Apexium%20Custom%20Build%20Inquiry"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-white/10 transition"
                  >
                    <Mail className="h-3.5 w-3.5" /> Email Sales
                  </a>
                </div>
              ) : (
                <Link
                  href="/onboard"
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-xs font-bold transition ${
                    tier.popular
                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                      : 'border border-amber-400/40 bg-white/5 text-amber-200 hover:bg-white/15'
                  }`}
                >
                  Start 90-Day Free Trial <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
