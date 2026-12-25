'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface FilmAct {
  eyebrow: string;
  headline: string;
  subline: string;
  kind: 'hook' | 'pain' | 'graphic' | 'proof' | 'cta';
  durationMs: number;
}

interface FilmItem {
  id: string;
  number: string;
  title: string;
  psychology: string;
  photo: string;
  acts: FilmAct[];
}

const FILMS: FilmItem[] = [
  {
    id: 'silent-admissions',
    number: 'I',
    title: 'The Silent Admissions Test',
    psychology: 'Status · First Impressions · Loss Aversion',
    photo: '/brand/hero-campus.jpg',
    acts: [
      {
        eyebrow: 'Prospective Parents',
        headline: 'Before a parent visits your gate, they judge your school on a screen.',
        subline: 'First impressions are decided in seconds.',
        kind: 'hook',
        durationMs: 4200,
      },
      {
        eyebrow: 'The Hidden Cost',
        headline: 'Broken links and paper forms silently turn away discerning families.',
        subline: 'Your finest academic work deserves a home worthy of your name.',
        kind: 'pain',
        durationMs: 4400,
      },
      {
        eyebrow: 'Apexium for Schools',
        headline: 'An editorial website & online admissions desk.',
        subline: 'Built with restraint. Tailored exclusively to your school identity.',
        kind: 'graphic',
        durationMs: 5200,
      },
      {
        eyebrow: 'Effortless Enrolment',
        headline: 'Instant reference emails. Scheduled tours. Formal offer letters.',
        subline: 'Turn curiosity into confident admissions — automatically.',
        kind: 'proof',
        durationMs: 4200,
      },
      {
        eyebrow: 'Begin with Clarity',
        headline: 'APEXIUM',
        subline: '90 Days Complimentary · Register Your School Today',
        kind: 'cta',
        durationMs: 4500,
      },
    ],
  },
  {
    id: 'bursary-order',
    number: 'II',
    title: 'Bursary Without Awkwardness',
    psychology: 'Revenue Certainty · Dignity · Relief',
    photo: '/brand/pillar-admissions.jpg',
    acts: [
      {
        eyebrow: 'Midnight Before Resumption',
        headline: 'Still matching blurry transfer screenshots on WhatsApp?',
        subline: 'Unreconciled tuition costs schools more than lost hours.',
        kind: 'hook',
        durationMs: 4200,
      },
      {
        eyebrow: 'Cash Flow & Dignity',
        headline: 'Awkward phone calls strain the relationship you built with parents.',
        subline: 'Clarity restores both revenue and mutual respect.',
        kind: 'pain',
        durationMs: 4400,
      },
      {
        eyebrow: 'Financial Order',
        headline: 'Every payment reconciled. Every receipt stamped instantly.',
        subline: 'Dedicated accounts, automated reminders, and calm oversight.',
        kind: 'graphic',
        durationMs: 5200,
      },
      {
        eyebrow: 'Complete Ledger',
        headline: 'Invoices. Expenses. Requisitions & Stock Control.',
        subline: 'One transparent bursary desk built for school proprietors.',
        kind: 'proof',
        durationMs: 4200,
      },
      {
        eyebrow: 'Protect Your Cash Flow',
        headline: 'APEXIUM',
        subline: '90 Days Complimentary · Register Your School Today',
        kind: 'cta',
        durationMs: 4500,
      },
    ],
  },
  {
    id: 'result-night',
    number: 'III',
    title: 'Result Night, Reimagined',
    psychology: 'Contrast Principle · Time Reclamation',
    photo: '/brand/pillar-academics.jpg',
    acts: [
      {
        eyebrow: 'End of Term',
        headline: 'Closing a term should never feel like an emergency.',
        subline: 'Yet exhausted teachers still stay up totalling columns by hand.',
        kind: 'hook',
        durationMs: 4200,
      },
      {
        eyebrow: 'Protecting Trust',
        headline: 'One arithmetic mistake can undo a whole term of excellent teaching.',
        subline: 'Your families expect accuracy, authority, and polish.',
        kind: 'pain',
        durationMs: 4400,
      },
      {
        eyebrow: 'Precision in Minutes',
        headline: 'Broadsheets, reports & behavioural ratings — perfected.',
        subline: 'Custom CA & Exam splits with your crest, stamp, and signature.',
        kind: 'graphic',
        durationMs: 5200,
      },
      {
        eyebrow: 'Timed Examinations',
        headline: 'Online assessments & structured lesson libraries under one portal.',
        subline: 'Give your educators their evenings back.',
        kind: 'proof',
        durationMs: 4200,
      },
      {
        eyebrow: 'Elevate Every Term',
        headline: 'APEXIUM',
        subline: '90 Days Complimentary · Register Your School Today',
        kind: 'cta',
        durationMs: 4500,
      },
    ],
  },
  {
    id: 'gate-trust',
    number: 'IV',
    title: 'Trust at the School Gate',
    psychology: 'Safeguarding · Trust · Authority',
    photo: '/brand/pillar-website.jpg',
    acts: [
      {
        eyebrow: 'The First Promise',
        headline: 'Parents do not buy a curriculum first. They buy peace of mind.',
        subline: 'Every morning begins with one question: Is my child safe?',
        kind: 'hook',
        durationMs: 4200,
      },
      {
        eyebrow: 'Beyond Paper Registers',
        headline: 'Paper sheets can be signed late, photographed, or filled from home.',
        subline: 'Modern safeguarding demands proof that cannot be forged.',
        kind: 'pain',
        durationMs: 4400,
      },
      {
        eyebrow: 'Verified Presence',
        headline: 'Rotating gate QR. Campus GPS & device lock.',
        subline: 'Parents receive instant arrival confirmation when pupils check in.',
        kind: 'graphic',
        durationMs: 5200,
      },
      {
        eyebrow: 'Authorised Dismissal',
        headline: 'Six-digit pick-up codes & real-time transit updates.',
        subline: 'Become the most trusted campus in your city.',
        kind: 'proof',
        durationMs: 4200,
      },
      {
        eyebrow: 'Safeguard with Confidence',
        headline: 'APEXIUM',
        subline: '90 Days Complimentary · Register Your School Today',
        kind: 'cta',
        durationMs: 4500,
      },
    ],
  },
  {
    id: 'workload-to-legacy',
    number: 'V',
    title: 'From Workload to Legacy',
    psychology: 'Founder Identity · Autonomy · Risk Reversal',
    photo: '/brand/pillar-future.jpg',
    acts: [
      {
        eyebrow: 'Founder Perspective',
        headline: 'You did not found a school to drown in spreadsheets.',
        subline: 'You founded it to shape minds and leave an enduring legacy.',
        kind: 'hook',
        durationMs: 4200,
      },
      {
        eyebrow: 'The Cost of Fragmentation',
        headline: 'Five disconnected apps keep school owners chained to the desk.',
        subline: 'When systems scatter, leadership loses stillness and sight.',
        kind: 'pain',
        durationMs: 4400,
      },
      {
        eyebrow: 'One Quiet Command',
        headline: 'Every division, ledger & report. United under your crest.',
        subline: 'Strictly isolated per campus with regional pricing built to scale.',
        kind: 'graphic',
        durationMs: 5200,
      },
      {
        eyebrow: 'No Risk to Begin',
        headline: 'Experience every feature free for ninety full days.',
        subline: 'Your website, portal, admissions & bursary — live from day one.',
        kind: 'proof',
        durationMs: 4200,
      },
      {
        eyebrow: 'Build What Endures',
        headline: 'APEXIUM',
        subline: '90 Days Complimentary · Register Your School Today',
        kind: 'cta',
        durationMs: 4500,
      },
    ],
  },
];

function FilmGraphicVisual({ filmId }: { filmId: string }) {
  if (filmId === 'silent-admissions') {
    return (
      <div className="bg-white text-[#1D2430] border border-[#C4A56A] p-6 max-w-sm w-full space-y-4">
        <div className="h-px w-10 bg-[#9E2A4B]" />
        <p className="text-[10px] uppercase tracking-[0.2em] text-[#7A8390]">Online Admission Confirmed</p>
        <p className="font-serif text-3xl text-[#132238]">APP-2027-8492A</p>
        <div className="border-t border-[#DDD7CC] pt-3 space-y-1.5 text-xs text-[#4F5A69]">
          <div className="flex justify-between"><span>Campus Tour</span><span className="text-[#9E2A4B] font-semibold">Scheduled</span></div>
          <div className="flex justify-between"><span>Offer Letter</span><span className="text-[#1D4738] font-semibold">Ready</span></div>
        </div>
      </div>
    );
  }
  if (filmId === 'bursary-order') {
    return (
      <div className="bg-[#0F1B2D]/90 border border-[#C4A56A]/60 p-7 max-w-sm w-full text-center space-y-3">
        <svg viewBox="0 0 120 120" className="h-32 w-32 mx-auto">
          <circle cx="60" cy="60" r="48" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="8" />
          <circle
            cx="60"
            cy="60"
            r="48"
            fill="none"
            stroke="#C4A56A"
            strokeWidth="8"
            strokeDasharray="289 302"
            strokeLinecap="round"
            transform="rotate(-90 60 60)"
          />
          <text x="60" y="68" textAnchor="middle" fill="#FFFFFF" className="font-serif text-2xl">96%</text>
        </svg>
        <p className="text-[10px] uppercase tracking-[0.22em] text-[#E6D6B8]">Fees Reconciled Automatically</p>
      </div>
    );
  }
  if (filmId === 'result-night') {
    return (
      <div className="bg-white text-[#1D2430] border border-[#C4A56A] p-6 max-w-sm w-full space-y-3.5">
        <p className="text-[10px] uppercase tracking-[0.2em] text-[#7A8390]">Verified Broadsheet</p>
        {[
          ['Mathematics', 94],
          ['English', 88],
          ['Basic Science', 91],
          ['Digital Tech', 95],
        ].map(([subj, pct]) => (
          <div key={subj} className="space-y-1">
            <div className="flex justify-between text-xs text-[#132238]">
              <span>{subj}</span>
              <span className="font-semibold">{pct}%</span>
            </div>
            <div className="h-1.5 bg-[#ECE8DF] w-full">
              <div className="h-full bg-[#132238]" style={{ width: `${pct}%` }} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (filmId === 'gate-trust') {
    return (
      <div className="bg-[#0F1B2D]/90 border border-[#C4A56A]/60 p-7 max-w-sm w-full text-center space-y-4">
        <div className="mx-auto h-28 w-28 rounded-full border-2 border-[#C4A56A] flex flex-col items-center justify-center relative">
          <span className="font-serif text-3xl text-[#E6D6B8]">45s</span>
          <span className="text-[9px] uppercase tracking-[0.2em] text-white/70">Live QR</span>
        </div>
        <p className="text-xs text-[#E6D6B8]">Safe Arrival Confirmed · 07:42 AM</p>
      </div>
    );
  }
  return (
    <div className="bg-[#0F1B2D]/90 border border-[#C4A56A]/60 p-7 max-w-sm w-full text-center space-y-3">
      <div className="mx-auto h-16 w-16 border border-[#C4A56A] flex items-center justify-center font-serif text-3xl text-[#E6D6B8]">
        A
      </div>
      <div className="grid grid-cols-2 gap-2 pt-2 text-[10px] uppercase tracking-[0.16em] text-white/85">
        <span className="border border-white/15 py-2">Website</span>
        <span className="border border-white/15 py-2">Admissions</span>
        <span className="border border-white/15 py-2">Reports</span>
        <span className="border border-white/15 py-2">Bursary</span>
      </div>
    </div>
  );
}

export function MarketingFilmsShowcase({ countryCode }: { countryCode: string }) {
  const [filmIdx, setFilmIdx] = useState(0);
  const [actIdx, setActIdx] = useState(0);
  const [playing, setPlaying] = useState(true);

  const film = FILMS[filmIdx]!;
  const act = film.acts[actIdx]!;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (actIdx < film.acts.length - 1) {
        setActIdx((prev) => prev + 1);
      } else {
        setActIdx(0);
        setFilmIdx((prev) => (prev + 1) % FILMS.length);
      }
    }, act.durationMs);
    return () => window.clearTimeout(timer);
  }, [act.durationMs, actIdx, film.acts.length, playing]);

  function selectFilm(nextIdx: number) {
    setFilmIdx(nextIdx);
    setActIdx(0);
    setPlaying(true);
  }

  return (
    <div className="space-y-10">
      {/* Cinema Stage */}
      <div className="relative aspect-[16/9] min-h-[380px] w-full overflow-hidden bg-[#0E1A2B] border border-[#DDD7CC] text-white">
        <img
          src={film.photo}
          alt={film.title}
          className="absolute inset-0 h-full w-full object-cover object-center scale-105 transition-all duration-[4000ms]"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              act.kind === 'cta'
                ? 'radial-gradient(circle, rgba(19,34,56,0.88) 0%, rgba(11,20,34,0.96) 100%)'
                : 'linear-gradient(90deg, rgba(11,20,34,0.92) 0%, rgba(19,34,56,0.80) 58%, rgba(19,34,56,0.62) 100%)',
          }}
        />

        {/* Corner framing */}
        <div className="pointer-events-none absolute inset-4 sm:inset-7">
          <span className="absolute left-0 top-0 h-5 w-5 border-l border-t border-[#C4A56A]/50" />
          <span className="absolute right-0 top-0 h-5 w-5 border-r border-t border-[#C4A56A]/50" />
          <span className="absolute left-0 bottom-0 h-5 w-5 border-l border-b border-[#C4A56A]/50" />
          <span className="absolute right-0 bottom-0 h-5 w-5 border-r border-b border-[#C4A56A]/50" />
        </div>

        {/* Active Act Content */}
        <div className="relative z-10 h-full flex flex-col justify-center p-8 sm:p-14 lg:p-16">
          {act.kind === 'cta' ? (
            <div className="text-center space-y-4 max-w-xl mx-auto">
              <div className="mx-auto h-16 w-16 border border-[#C4A56A] flex items-center justify-center font-serif text-3xl text-[#E6D6B8]">
                A
              </div>
              <div className="mx-auto h-px w-20 bg-[#9E2A4B]" />
              <p className="font-serif text-4xl sm:text-6xl tracking-[0.18em] text-white">
                {act.headline}
              </p>
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#E6D6B8]">{act.eyebrow}</p>
              <p className="text-xs sm:text-sm text-white/80">{act.subline}</p>
              <div className="pt-2">
                <Link
                  href={`/onboard?country=${encodeURIComponent(countryCode)}`}
                  className="inline-block bg-white px-7 py-3 text-[11px] uppercase tracking-[0.18em] font-semibold text-[#132238] hover:bg-[#F6F4EF]"
                >
                  Register Your School
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid gap-8 lg:grid-cols-12 items-center">
              <div className={act.kind === 'graphic' ? 'lg:col-span-7 space-y-4' : 'lg:col-span-9 space-y-5'}>
                <div className="h-px w-12 bg-[#9E2A4B]" />
                <p className="text-[10px] sm:text-xs uppercase tracking-[0.24em] text-[#E6D6B8]">
                  Film {film.number} &middot; {act.eyebrow}
                </p>
                <h2 className="font-serif font-normal text-2xl sm:text-4xl lg:text-5xl leading-[1.12] text-white">
                  {act.headline}
                </h2>
                <p className="font-serif italic text-lg sm:text-2xl text-[#E6D6B8]">
                  {act.subline}
                </p>
              </div>
              {act.kind === 'graphic' && (
                <div className="hidden lg:flex lg:col-span-5 justify-end">
                  <FilmGraphicVisual filmId={film.id} />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom controls & act pips */}
        <div className="absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-gradient-to-t from-[#0B1422]/90 to-transparent text-[10px] uppercase tracking-[0.18em] text-white/75">
          <div className="flex items-center gap-2">
            {film.acts.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Jump to act ${i + 1}`}
                onClick={() => setActIdx(i)}
                className={`h-1 transition-all cursor-pointer ${
                  i === actIdx ? 'w-10 bg-[#C4A56A]' : 'w-4 bg-white/30 hover:bg-white/60'
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="hover:text-white cursor-pointer"
            >
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (actIdx < film.acts.length - 1) setActIdx(actIdx + 1);
                else selectFilm((filmIdx + 1) % FILMS.length);
              }}
              className="hover:text-white cursor-pointer"
            >
              Next &rarr;
            </button>
          </div>
        </div>
      </div>

      {/* Film Selector Index */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {FILMS.map((item, idx) => {
          const active = idx === filmIdx;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectFilm(idx)}
              className={`text-left border p-4 transition-colors cursor-pointer space-y-1.5 ${
                active
                  ? 'border-[#132238] bg-[#132238] text-white'
                  : 'border-[#DDD7CC] bg-white text-[#1D2430] hover:border-[#132238]'
              }`}
            >
              <span
                className={`block font-serif italic text-base ${
                  active ? 'text-[#E6D6B8]' : 'text-[#9E2A4B]'
                }`}
              >
                Film {item.number}
              </span>
              <span className="block font-serif text-lg leading-snug">{item.title}</span>
              <span
                className={`block text-[10px] tracking-[0.06em] ${
                  active ? 'text-white/65' : 'text-[#7A8390]'
                }`}
              >
                {item.psychology}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
