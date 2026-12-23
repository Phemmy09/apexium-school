'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import {
  AI_PACKS,
  BASE_MONTHLY_NAIRA,
  EXTRA_CAMPUS_NAIRA,
  EXTRA_STUDENT_NAIRA,
  EXTRA_TEACHER_NAIRA,
  INCLUDED_STUDENTS,
  INCLUDED_TEACHERS,
  calculateMonthlySubscription,
  type AiCreditPackId,
} from '@/lib/billing/pricing';
import { Badge } from '@/components/ui/badge';

export function PricingCalculator() {
  const [students, setStudents] = useState(80);
  const [teachers, setTeachers] = useState(8);
  const [campuses, setCampuses] = useState(1);
  const [aiPack, setAiPack] = useState<AiCreditPackId>('standard');

  const quote = calculateMonthlySubscription({
    studentCount: students,
    teacherCount: teachers,
    campusCount: campuses,
    aiCreditPack: aiPack,
  });

  return (
    <section className="rounded-3xl border border-amber-500/30 bg-slate-900/90 p-6 sm:p-10 space-y-8">
      <div className="space-y-2 max-w-2xl">
        <Badge variant="gold" className="bg-amber-400/15 text-amber-300 border-amber-400/40">
          3 Months Free Trial • Pay Only As You Grow
        </Badge>
        <h2 className="font-serif text-3xl sm:text-4xl font-bold text-white">
          Simple, Transparent Pricing — Starting at ₦5,000/month
        </h2>
        <p className="text-sm text-slate-300">
          Every onboarded school explores <strong>all features free for 90 days</strong> (no card
          required). Afterwards, billing adjusts fairly based on active students, teachers, campus
          locations, and Agentic AI credits — renewed automatically via Paystack.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div>
            <div className="flex justify-between text-xs font-semibold mb-1.5">
              <span className="text-slate-200">Active Students</span>
              <span className="text-amber-300 font-mono">
                {students} students (first {INCLUDED_STUDENTS} included, +₦{EXTRA_STUDENT_NAIRA}/extra)
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={1500}
              step={10}
              value={students}
              onChange={(e) => setStudents(Number(e.target.value))}
              className="w-full accent-amber-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold mb-1.5">
              <span className="text-slate-200">Teachers &amp; Staff</span>
              <span className="text-amber-300 font-mono">
                {teachers} staff (first {INCLUDED_TEACHERS} included, +₦{EXTRA_TEACHER_NAIRA}/extra)
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={100}
              value={teachers}
              onChange={(e) => setTeachers(Number(e.target.value))}
              className="w-full accent-amber-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold mb-1.5">
              <span className="text-slate-200">Campus Locations</span>
              <span className="text-amber-300 font-mono">
                {campuses} campus{campuses > 1 ? 'es' : ''} (1 included, +₦
                {EXTRA_CAMPUS_NAIRA.toLocaleString()}/extra)
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={campuses}
              onChange={(e) => setCampuses(Number(e.target.value))}
              className="w-full accent-amber-400"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" /> Agentic AI Credit Pack
            </label>
            <div className="grid gap-2 sm:grid-cols-3">
              {(Object.keys(AI_PACKS) as AiCreditPackId[]).map((id) => {
                const pack = AI_PACKS[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setAiPack(id)}
                    className={`rounded-xl border p-3 text-left text-xs transition cursor-pointer ${
                      aiPack === id
                        ? 'border-amber-400 bg-amber-400/15 text-white'
                        : 'border-white/15 bg-white/[0.03] text-slate-300 hover:border-amber-400/40'
                    }`}
                  >
                    <div className="font-bold capitalize">{id}</div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      {pack.credits.toLocaleString()} credits/mo
                    </div>
                    <div className="font-mono text-amber-300 font-bold mt-1">
                      {pack.monthlyNaira === 0 ? 'Included' : `+₦${pack.monthlyNaira.toLocaleString()}`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-amber-400/40 bg-[#0D1017] p-6 space-y-5">
          <div>
            <span className="text-xs uppercase tracking-wider font-bold text-emerald-400">
              First 90 Days: ₦0 (FREE)
            </span>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="font-serif text-4xl font-bold text-white">
                ₦{quote.totalNaira.toLocaleString()}
              </span>
              <span className="text-xs text-slate-400">/ month after trial</span>
            </div>
          </div>

          <ul className="space-y-2 text-xs text-slate-300 border-t border-white/10 pt-4">
            <li className="flex justify-between">
              <span>Base platform (up to 100 students, 10 staff, 1 campus)</span>
              <span className="font-mono text-white">₦{BASE_MONTHLY_NAIRA.toLocaleString()}</span>
            </li>
            {quote.extraStudentsCount > 0 && (
              <li className="flex justify-between">
                <span>+{quote.extraStudentsCount} extra students</span>
                <span className="font-mono text-white">₦{quote.extraStudentsNaira.toLocaleString()}</span>
              </li>
            )}
            {quote.extraTeachersCount > 0 && (
              <li className="flex justify-between">
                <span>+{quote.extraTeachersCount} extra teachers</span>
                <span className="font-mono text-white">₦{quote.extraTeachersNaira.toLocaleString()}</span>
              </li>
            )}
            {quote.extraCampusesCount > 0 && (
              <li className="flex justify-between">
                <span>+{quote.extraCampusesCount} extra campus(es)</span>
                <span className="font-mono text-white">₦{quote.extraCampusesNaira.toLocaleString()}</span>
              </li>
            )}
            {quote.aiPackNaira > 0 && (
              <li className="flex justify-between">
                <span>Agentic AI ({quote.aiCreditPack})</span>
                <span className="font-mono text-white">₦{quote.aiPackNaira.toLocaleString()}</span>
              </li>
            )}
          </ul>

          <div className="space-y-2 text-xs text-emerald-300">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" /> Full access to every feature during 90-day trial
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" /> Automatic monthly Paystack billing after day 90
            </div>
          </div>

          <Link
            href="/onboard"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3.5 text-sm font-bold text-slate-950 hover:bg-amber-300 transition"
          >
            Start Your 90-Day Free Trial <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
