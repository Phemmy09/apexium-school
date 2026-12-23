'use client';

import { useState } from 'react';
import { CreditCard, ShieldAlert, CheckCircle2, Sparkles } from 'lucide-react';
import {
  AI_PACKS,
  calculateMonthlySubscription,
  getTrialBillingState,
  type AiCreditPackId,
} from '@/lib/billing/pricing';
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
  initialAiPack,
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
  initialAiPack: AiCreditPackId;
  aiTokenBalance: number;
  subscriptions: SubscriptionHistoryRow[];
  isOwner: boolean;
}) {
  const [campusCount, setCampusCount] = useState(Math.max(1, initialCampusCount || 1));
  const [aiPack, setAiPack] = useState<AiCreditPackId>(initialAiPack || 'standard');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const billing = getTrialBillingState({
    status,
    trial_ends_at: trialEndsAt,
    renews_on: renewsOn,
  });

  const quote = calculateMonthlySubscription({
    studentCount,
    teacherCount,
    campusCount,
    aiCreditPack: aiPack,
  });

  async function handleSubscribe() {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/billing/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campus_count: campusCount, ai_credit_pack: aiPack }),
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
              {schoolName} — Billing &amp; Subscription Plan
            </h2>
          </div>
          <Badge variant={billing.isLocked ? 'urgent' : billing.phase === 'trial_active' ? 'gold' : 'emerald'}>
            {billing.phase === 'trial_active'
              ? `Free Trial: ${billing.daysLeft} Day(s) Left`
              : billing.phase === 'trial_expired'
                ? '90-Day Trial Ended — Subscribe to Resume'
                : billing.phase === 'renewal_due'
                  ? 'Monthly Renewal Past Due'
                  : 'Active Subscription'}
          </Badge>
        </div>
        <p className="text-sm text-slate-700">
          {billing.phase === 'trial_active'
            ? `Enjoy full access to every feature free until ${trialEndsAt ? formatLagosDate(trialEndsAt, false) : 'the end of your 90-day trial'}. Subscribe anytime below to enable automatic monthly renewal via Paystack.`
            : billing.isLocked
              ? 'Your free trial or renewal window has ended. Complete your monthly subscription payment below via Paystack to immediately restore full Staff Dashboard access.'
              : `Your school is active${renewsOn ? ` — next automatic renewal: ${formatLagosDate(renewsOn, false)}` : ''}.`}
        </p>
        <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-amber-700" /> Current AI Credit Balance:{' '}
          <span className="font-mono">{aiTokenBalance.toLocaleString()} credits</span>
        </div>
      </Card>

      <Card className="space-y-5">
        <h3 className="font-bold text-lg">Your Dynamic Monthly Plan (Minimum ₦5,000/mo)</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <span className="text-[11px] text-slate-500 block">Active Students</span>
            <strong className="text-xl">{studentCount}</strong>
            <span className="block text-[11px] text-slate-500">100 included • +₦25/extra</span>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <span className="text-[11px] text-slate-500 block">Active Teachers / Staff</span>
            <strong className="text-xl">{teacherCount}</strong>
            <span className="block text-[11px] text-slate-500">10 included • +₦200/extra</span>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <label className="text-[11px] text-slate-500 block mb-1">Campus Locations</label>
            <input
              type="number"
              min={1}
              max={50}
              value={campusCount}
              onChange={(e) => setCampusCount(Math.max(1, Number(e.target.value)))}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-bold"
            />
            <span className="block text-[10px] text-slate-500 mt-0.5">1 included • +₦3,000/extra</span>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <label className="text-[11px] text-slate-500 block mb-1">Agentic AI Pack</label>
            <select
              value={aiPack}
              onChange={(e) => setAiPack(e.target.value as AiCreditPackId)}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-bold"
            >
              {(Object.keys(AI_PACKS) as AiCreditPackId[]).map((id) => (
                <option key={id} value={id}>
                  {id.toUpperCase()} ({AI_PACKS[id].credits.toLocaleString()} cr —{' '}
                  {AI_PACKS[id].monthlyNaira === 0 ? 'Free' : `+₦${AI_PACKS[id].monthlyNaira.toLocaleString()}`})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-xl bg-slate-950 text-white p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs text-amber-300 uppercase tracking-wider font-bold">
              Estimated Monthly Subscription
            </span>
            <div className="font-serif text-3xl font-bold mt-1">
              ₦{quote.totalNaira.toLocaleString()}{' '}
              <span className="text-sm font-sans font-normal text-slate-300">/ month</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Base ₦5,000 + ₦{quote.extraStudentsNaira.toLocaleString()} students + ₦
              {quote.extraTeachersNaira.toLocaleString()} staff + ₦
              {quote.extraCampusesNaira.toLocaleString()} campuses + ₦
              {quote.aiPackNaira.toLocaleString()} AI pack
            </p>
          </div>
          {isOwner ? (
            <Button type="button" disabled={loading} onClick={() => void handleSubscribe()}>
              <CreditCard className="h-4 w-4 mr-1.5" />
              {loading ? 'Redirecting to Paystack...' : 'Pay & Enable Auto-Renewal'}
            </Button>
          ) : (
            <Badge variant="neutral">Only School Owner can subscribe</Badge>
          )}
        </div>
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
