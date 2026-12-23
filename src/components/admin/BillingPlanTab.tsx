'use client';

import { useState } from 'react';
import {
  CreditCard,
  ShieldAlert,
  CheckCircle2,
  Sparkles,
  MessageCircle,
} from 'lucide-react';
import {
  extractSavedBillingPlan,
  extractSavedRegionCurrency,
  getTierQuote,
  getTrialBillingState,
  ORDERED_TIER_IDS,
  recommendTierForUsage,
  SUBSCRIPTION_TIERS,
  type BillingCycle,
  type PaidTierId,
} from '@/lib/billing/pricing';
import {
  formatRegionalTierPrice,
  getRegionProfileByCountry,
} from '@/lib/geo/region';
import { formatLagosDate, formatNaira } from '@/lib/format';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export interface SubscriptionHistoryRow {
  id: string;
  reference: string;
  amount_kobo: number;
  student_count: number;
  teacher_count: number;
  campus_count: number;
  ai_credit_pack: string;
  status: string;
  paid_at: string | null;
  billing_period_end: string | null;
  created_at: string;
}

export function BillingPlanTab({
  schoolName,
  status,
  trialEndsAt,
  renewsOn,
  studentCount,
  teacherCount,
  initialCampusCount,
  portalToggles,
  aiTokenBalance,
  subscriptions,
  isOwner,
}: {
  schoolName: string;
  status: string;
  trialEndsAt: string | null;
  renewsOn: string | null;
  studentCount: number;
  teacherCount: number;
  initialCampusCount: number;
  portalToggles?: unknown;
  aiTokenBalance: number;
  subscriptions: SubscriptionHistoryRow[];
  isOwner: boolean;
}) {
  const saved = extractSavedBillingPlan(portalToggles);
  const savedRegion = extractSavedRegionCurrency(portalToggles);
  const regionProfile = {
    ...getRegionProfileByCountry(savedRegion.countryCode, { timezone: savedRegion.timezone }),
    currency: savedRegion.currencyCode,
  };
  const recommended = recommendTierForUsage({
    studentCount,
    teacherCount,
    campusCount: Math.max(1, initialCampusCount || 1),
  });
  const rank: Record<PaidTierId, number> = { starter: 1, growth: 2, prestige: 3 };
  const initialSelected: PaidTierId =
    rank[saved.tierId] >= rank[recommended] ? saved.tierId : recommended;

  const [selectedTier, setSelectedTier] = useState<PaidTierId>(initialSelected);
  const [cycle, setCycle] = useState<BillingCycle>(saved.cycle);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const billing = getTrialBillingState({
    status,
    trial_ends_at: trialEndsAt,
    renews_on: renewsOn,
  });

  const activeQuote = getTierQuote(selectedTier, cycle);

  async function handleSubscribe(tierId: PaidTierId) {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/billing/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier_id: tierId, billing_cycle: cycle }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { authorization_url: string };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data?.authorization_url) {
        throw new Error(json.error?.message || 'Unable to start Paystack checkout.');
      }
      window.location.href = json.data.authorization_url;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Checkout failed.');
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card
        className={`space-y-3 border-2 ${
          billing.isLocked
            ? 'border-red-400 bg-red-50'
            : billing.phase === 'trial_active'
              ? 'border-amber-400 bg-amber-50/70'
              : 'border-emerald-400 bg-emerald-50/70'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {billing.isLocked ? (
              <ShieldAlert className="h-5 w-5 text-red-700" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-emerald-700" />
            )}
            <h2 className="font-serif text-2xl font-bold text-slate-950">
              {schoolName} — Subscription &amp; Plan
            </h2>
          </div>
          <Badge variant={billing.isLocked ? 'urgent' : billing.phase === 'trial_active' ? 'gold' : 'emerald'}>
            {billing.phase === 'trial_active'
              ? `Free Trial: ${billing.daysLeft} Day(s) Left`
              : billing.phase === 'trial_expired'
                ? '90-Day Trial Ended — Subscribe to Resume'
                : billing.phase === 'renewal_due'
                  ? 'Renewal Past Due'
                  : `Active: ${SUBSCRIPTION_TIERS[saved.tierId].name} (${saved.cycle})`}
          </Badge>
        </div>

        <p className="text-sm text-slate-700">
          Current usage: <strong>{studentCount} students</strong> •{' '}
          <strong>{teacherCount} active staff</strong> •{' '}
          <strong>{Math.max(1, initialCampusCount || 1)} campus(es)</strong> •{' '}
          <span className="inline-flex items-center gap-1 font-semibold">
            <Sparkles className="h-3.5 w-3.5 text-amber-700" />
            {aiTokenBalance.toLocaleString()} AI credits remaining
          </span>
        </p>

        {billing.phase === 'trial_active' && trialEndsAt && (
          <p className="text-xs text-slate-600">
            All features are unlocked free until{' '}
            <strong>{formatLagosDate(trialEndsAt, false)}</strong>. Automated reminders go out at
            30, 15, 10, 7, 3, 2, and 1 day(s) remaining.
          </p>
        )}
      </Card>

      <Card className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold text-lg">Choose Your Plan Tier</h3>
          <div className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setCycle('monthly')}
              className={`rounded-lg px-3.5 py-1.5 cursor-pointer ${
                cycle === 'monthly' ? 'bg-slate-950 text-amber-300' : 'text-slate-600'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setCycle('annual')}
              className={`rounded-lg px-3.5 py-1.5 cursor-pointer ${
                cycle === 'annual' ? 'bg-slate-950 text-amber-300' : 'text-slate-600'
              }`}
            >
              Annual (2 Months Free)
            </button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {ORDERED_TIER_IDS.map((tierId) => {
            const tier = SUBSCRIPTION_TIERS[tierId];
            const isCustom = tier.monthlyNaira === null;
            const isSelected = !isCustom && selectedTier === tierId;
            const isSavedPlan = !isCustom && saved.tierId === tierId;
            const isRecommended = tierId === recommended;

            return (
              <div
                key={tier.id}
                onClick={() => {
                  if (!isCustom) setSelectedTier(tier.id as PaidTierId);
                }}
                className={`rounded-2xl border p-4 flex flex-col justify-between space-y-4 transition ${
                  isCustom ? '' : 'cursor-pointer'
                } ${
                  isSelected
                    ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-400/50'
                    : 'border-slate-200 bg-white hover:border-amber-300'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <Badge variant={tier.popular ? 'gold' : 'neutral'}>{tier.name}</Badge>
                    <div className="flex flex-wrap gap-1">
                      {isSavedPlan && <Badge variant="gold">Selected Plan</Badge>}
                      {isRecommended && <Badge variant="emerald">Recommended</Badge>}
                    </div>
                  </div>
                  <div className="font-serif text-2xl font-bold text-slate-950">
                    {isCustom ? (
                      'Custom Quote'
                    ) : (
                      <>
                        {formatRegionalTierPrice(regionProfile, tierId as PaidTierId, cycle)}
                        <span className="text-xs font-sans font-normal text-slate-500">
                          /{cycle === 'annual' ? 'yr' : 'mo'}
                        </span>
                      </>
                    )}
                  </div>
                  {!isCustom && savedRegion.currencyCode !== 'NGN' && (
                    <div className="text-[10px] text-slate-500">
                      ≈ ₦{((cycle === 'annual' ? tier.annualNaira : tier.monthlyNaira) ?? 0).toLocaleString()} NGN settled via Paystack
                    </div>
                  )}
                  <ul className="space-y-1 text-[11px] text-slate-700">
                    {tier.highlights.slice(0, 5).map((h) => (
                      <li key={h}>• {h}</li>
                    ))}
                  </ul>
                </div>

                {isCustom ? (
                  <a
                    href={`https://wa.me/14245460129?text=${encodeURIComponent(`Hello Apexium, I would like a Custom Build quote for ${schoolName}.`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-600"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> Request Custom Build
                  </a>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant={isSelected ? 'dark' : 'outline'}
                    disabled={loading || !isOwner}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedTier(tier.id as PaidTierId);
                      void handleSubscribe(tier.id as PaidTierId);
                    }}
                    className="w-full"
                  >
                    <CreditCard className="h-3.5 w-3.5 mr-1" />
                    {isOwner ? `Pay ${tier.name}` : 'Owner Only'}
                  </Button>
                )}
              </div>
            );
          })}
        </div>

        {isOwner && (
          <div className="rounded-xl bg-slate-950 text-white p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs sm:text-sm">
              Selected: <strong className="text-amber-300">{activeQuote.tier.name}</strong> ({cycle}) —{' '}
              <strong>₦{activeQuote.amountNaira.toLocaleString()}</strong> •{' '}
              {activeQuote.aiCredits.toLocaleString()} AI credits granted immediately
            </div>
            <Button
              type="button"
              disabled={loading}
              onClick={() => void handleSubscribe(selectedTier)}
            >
              {loading ? 'Redirecting to Paystack...' : 'Pay & Enable Auto-Renewal'}
            </Button>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {errorMsg}
          </div>
        )}
      </Card>

      {subscriptions.length > 0 && (
        <Card className="space-y-3">
          <h3 className="font-bold text-base">Subscription Payment History</h3>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-100 text-xs uppercase">
                <tr>
                  <th className="px-3 py-2">Reference</th>
                  <th className="px-3 py-2">Amount</th>
                  <th className="px-3 py-2">Usage</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {subscriptions.map((sub) => (
                  <tr key={sub.id}>
                    <td className="px-3 py-2 font-mono text-xs">{sub.reference}</td>
                    <td className="px-3 py-2 font-bold">{formatNaira(sub.amount_kobo)}</td>
                    <td className="px-3 py-2 text-xs">
                      {sub.student_count} students • {sub.teacher_count} staff • {sub.campus_count} campus • {sub.ai_credit_pack}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant={sub.status === 'paid' ? 'emerald' : 'gold'}>{sub.status}</Badge>
                    </td>
                    <td className="px-3 py-2 text-xs">{formatLagosDate(sub.paid_at || sub.created_at, false)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
