'use client';

import { useEffect, useState } from 'react';

const LETTERS = ['A', 'P', 'E', 'X', 'I', 'U', 'M'];
const EXIT_START_MS = 4300;
const UNMOUNT_MS = 5000;

let hasPlayedInSpaSession = false;

export function ApexiumCinematicIntro() {
  const [visible, setVisible] = useState(() => !hasPlayedInSpaSession);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!visible) return;
    hasPlayedInSpaSession = true;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const exitDelay = reducedMotion ? 600 : EXIT_START_MS;
    const hideDelay = reducedMotion ? 1200 : UNMOUNT_MS;

    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, exitDelay);

    const hideTimer = window.setTimeout(() => {
      document.body.style.overflow = prevOverflow;
      setVisible(false);
    }, hideDelay);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(hideTimer);
      document.body.style.overflow = prevOverflow;
    };
  }, [visible]);

  function handleSkip() {
    setExiting(true);
    window.setTimeout(() => {
      document.body.style.overflow = '';
      setVisible(false);
    }, 350);
  }

  if (!visible) return null;

  return (
    <div
      role="presentation"
      aria-label="Apexium introductory animation"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden select-none transition-all duration-700 ease-out ${
        exiting ? 'opacity-0 -translate-y-4 pointer-events-none' : 'opacity-100 translate-y-0'
      }`}
      style={{
        background:
          'radial-gradient(ellipse at 50% 42%, #1B2F4D 0%, #132238 48%, #0B1422 100%)',
      }}
    >
      {/* Subtle ambient brass aura */}
      <div
        className="apexium-aura pointer-events-none absolute h-[420px] w-[420px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(196,165,106,0.28) 0%, rgba(196,165,106,0) 70%)',
        }}
      />

      {/* Architectural corner framing hairlines */}
      <div className="pointer-events-none absolute inset-5 sm:inset-10">
        <span className="absolute left-0 top-0 h-8 w-8 border-l border-t border-[#C4A56A]/40" />
        <span className="absolute right-0 top-0 h-8 w-8 border-r border-t border-[#C4A56A]/40" />
        <span className="absolute left-0 bottom-0 h-8 w-8 border-l border-b border-[#C4A56A]/40" />
        <span className="absolute right-0 bottom-0 h-8 w-8 border-r border-b border-[#C4A56A]/40" />
      </div>

      {/* Center Heraldic Emblem & Wordmark */}
      <div className="relative flex flex-col items-center px-6 text-center">
        <div className="relative h-32 w-32 sm:h-40 sm:w-40 flex items-center justify-center overflow-hidden">
          <svg
            viewBox="0 0 256 256"
            className="h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="apexiumBrass" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#F0E2C4" />
                <stop offset="50%" stopColor="#C4A56A" />
                <stop offset="100%" stopColor="#9D7D43" />
              </linearGradient>
              <clipPath id="apexiumShieldClip">
                <path d="M128 24 L212 56 V132 C212 184 176 220 128 238 C80 220 44 184 44 132 V56 Z" />
              </clipPath>
            </defs>

            {/* Outer shield fill */}
            <path
              d="M128 24 L212 56 V132 C212 184 176 220 128 238 C80 220 44 184 44 132 V56 Z"
              fill="#0E1A2B"
              fillOpacity="0.88"
            />

            {/* Animated brass light sheen sweeping across shield */}
            <g clipPath="url(#apexiumShieldClip)">
              <rect
                x="0"
                y="0"
                width="90"
                height="260"
                fill="rgba(230,214,184,0.32)"
                className="apexium-sheen"
              />
            </g>

            {/* Animated outer heraldic border */}
            <path
              d="M128 24 L212 56 V132 C212 184 176 220 128 238 C80 220 44 184 44 132 V56 Z"
              fill="none"
              stroke="url(#apexiumBrass)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="apexium-shield-outer"
            />

            {/* Animated inner hairline border */}
            <path
              d="M128 38 L198 65 V130 C198 174 168 205 128 221 C88 205 58 174 58 130 V65 Z"
              fill="none"
              stroke="#C4A56A"
              strokeWidth="1.5"
              strokeLinejoin="round"
              className="apexium-shield-inner"
            />
          </svg>

          {/* Classical Serif "A" Monogram */}
          <span
            className="apexium-monogram absolute font-serif font-normal text-6xl sm:text-7xl leading-none"
            style={{ color: '#E6D6B8', paddingBottom: '6px' }}
          >
            A
          </span>
        </div>

        {/* Expanding claret rule */}
        <div className="apexium-rule mt-7 mb-5 h-px w-24 sm:w-32 bg-[#9E2A4B]" />

        {/* Masked letter-by-letter "APEXIUM" reveal */}
        <div className="overflow-hidden py-1" aria-label="Apexium">
          <div className="flex items-center justify-center gap-1.5 sm:gap-3 font-serif font-normal text-4xl sm:text-6xl tracking-[0.18em] text-white">
            {LETTERS.map((char, idx) => (
              <span
                key={`${char}-${idx}`}
                className="apexium-letter"
                style={{
                  animationDelay: `${1.95 + idx * 0.08}s`,
                }}
              >
                {char}
              </span>
            ))}
          </div>
        </div>

        {/* Subtitle tracking settle */}
        <p className="apexium-subtitle mt-3.5 text-[10px] sm:text-xs uppercase text-[#E6D6B8]">
          For Schools
        </p>
      </div>

      {/* Bottom hairline progress bar & subtle Skip control */}
      <div className="absolute inset-x-0 bottom-0 h-[2px] bg-white/10">
        <div className="apexium-progress-bar h-full w-full bg-[#C4A56A]" />
      </div>

      <button
        type="button"
        onClick={handleSkip}
        className="absolute bottom-5 right-6 text-[10px] uppercase tracking-[0.22em] text-white/50 hover:text-white transition-colors cursor-pointer"
      >
        Skip
      </button>
    </div>
  );
}
