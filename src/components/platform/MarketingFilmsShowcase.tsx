'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

const TOTAL_SEC = 90.0;

const CHAPTERS = [
  { id: 'opener', label: '00 Opener', time: 0.0, role: 'Overview' },
  { id: 'onboard', label: '01 Self-Onboard', time: 6.0, role: 'School Owner' },
  { id: 'branding', label: '02 Branding & Fees', time: 20.0, role: 'School Owner' },
  { id: 'admissions', label: '03 Admissions & Tours', time: 31.5, role: 'Parent' },
  { id: 'portal', label: '04 Results, CBT & Fees', time: 43.0, role: 'Student & Parent' },
  { id: 'staff', label: '05 Staff & Gate QR', time: 58.0, role: 'Teacher & Security' },
  { id: 'bursary', label: '06 Bursary & CRM', time: 71.0, role: 'Bursar & Head' },
  { id: 'finale', label: '07 Launch Free', time: 81.5, role: 'Get Started' },
];

export function MarketingFilmsShowcase({ countryCode }: { countryCode: string }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const [curTime, setCurTime] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    const updateScale = () => {
      if (!wrapRef.current) return;
      const w = wrapRef.current.clientWidth;
      setScale(w / 1920);
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.data && ev.data.type === 'tick' && typeof ev.data.time === 'number') {
        setCurTime(ev.data.time);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  function seekTo(sec: number) {
    setCurTime(sec);
    iframeRef.current?.contentWindow?.postMessage({ type: 'seek', time: sec }, '*');
  }

  function togglePlay() {
    const next = !playing;
    setPlaying(next);
    iframeRef.current?.contentWindow?.postMessage({ type: next ? 'play' : 'pause' }, '*');
  }

  const activeChapter = [...CHAPTERS].reverse().find((c) => curTime >= c.time) || CHAPTERS[0]!;

  function formatSec(s: number): string {
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  return (
    <div className="space-y-6">
      {/* Responsive 16:9 Live 3D Stage */}
      <div
        ref={wrapRef}
        className="relative w-full aspect-[16/9] overflow-hidden bg-white border border-slate-200 shadow-2xl"
        style={{ borderRadius: '14px' }}
      >
        <iframe
          ref={iframeRef}
          src="/master-film/stage.html"
          title="Apexium Complete Step-by-Step 3D Walkthrough"
          className="border-0 origin-top-left pointer-events-none"
          style={{
            width: '1920px',
            height: '1080px',
            transform: `scale(${scale})`,
          }}
        />
      </div>

      {/* Scrubber & Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlay}
              className="rounded-lg bg-[#0f1d33] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#1a2f52] cursor-pointer"
            >
              {playing ? 'Pause' : 'Play'}
            </button>
            <span className="font-mono text-xs font-bold text-slate-700">
              {formatSec(curTime)} / {formatSec(TOTAL_SEC)}
            </span>
            <span className="hidden sm:inline text-xs font-semibold text-amber-700">
              {activeChapter.label} &middot; {activeChapter.role}
            </span>
          </div>
          <Link
            href={`/onboard?country=${encodeURIComponent(countryCode)}`}
            className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-950 hover:bg-amber-400"
          >
            Register Your School (90 Days Free) &rarr;
          </Link>
        </div>

        <input
          type="range"
          min={0}
          max={TOTAL_SEC}
          step={0.1}
          value={curTime}
          aria-label="Walkthrough timeline"
          onChange={(e) => seekTo(Number(e.target.value))}
          className="w-full accent-amber-500 cursor-pointer"
        />

        {/* Chapter Jump Buttons */}
        <div className="grid gap-2 grid-cols-2 sm:grid-cols-4 lg:grid-cols-8">
          {CHAPTERS.map((ch) => {
            const active = activeChapter.id === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => seekTo(ch.time)}
                className={`text-left rounded-lg border px-3 py-2 text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? 'border-[#0f1d33] bg-[#0f1d33] text-amber-300'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-amber-400'
                }`}
              >
                <span className="block truncate">{ch.label}</span>
                <span
                  className={`block text-[10px] font-normal mt-0.5 truncate ${
                    active ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {ch.role}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
