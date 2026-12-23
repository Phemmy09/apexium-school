'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export function LiveKioskClient({
  schoolSlug,
  schoolName,
}: {
  schoolSlug: string;
  schoolName: string;
}) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(45);
  const [lagosTime, setLagosTime] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const fetchToken = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/attendance/kiosk-token?school_slug=${encodeURIComponent(schoolSlug)}`,
        { cache: 'no-store' }
      );
      const json = (await res.json()) as {
        ok: boolean;
        data?: { qrDataUrl: string; secondsLeft: number };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setErrorMsg(json.error?.message || 'Unable to load rotating QR code.');
        return;
      }
      setErrorMsg('');
      setQrDataUrl(json.data.qrDataUrl);
      setSecondsLeft(json.data.secondsLeft);
    } catch {
      setErrorMsg('Connection interrupted — retrying automatically...');
    }
  }, [schoolSlug]);

  useEffect(() => {
    const initial = window.setTimeout(() => {
      void fetchToken();
    }, 0);
    return () => window.clearTimeout(initial);
  }, [fetchToken]);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setLagosTime(
        new Intl.DateTimeFormat('en-NG', {
          timeZone: 'Africa/Lagos',
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        }).format(new Date())
      );
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void fetchToken();
          return 45;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(tick);
  }, [fetchToken]);

  const progressPct = Math.max(0, Math.min(100, (secondsLeft / 45) * 100));

  return (
    <div className="min-h-screen bg-[#0D1017] text-white flex flex-col items-center justify-center px-4 py-10 text-center space-y-6">
      <div className="space-y-2 max-w-xl">
        <Badge variant="gold" className="bg-amber-400/15 text-amber-300 border-amber-400/40">
          Live Anti-Cheat Attendance Kiosk
        </Badge>
        <h1 className="font-serif text-3xl sm:text-5xl font-bold">{schoolName}</h1>
        <p className="text-sm text-slate-300">
          Scan directly with your registered phone camera to mark arrival. Screenshots expire in 45
          seconds.
        </p>
      </div>

      <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-2xl border-4 border-amber-400 space-y-4 w-full max-w-sm">
        {errorMsg ? (
          <div className="py-16 text-sm font-semibold text-red-700">{errorMsg}</div>
        ) : qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`Live Gate Attendance QR for ${schoolName}`}
            className="w-64 h-64 sm:w-72 sm:h-72 mx-auto rounded-xl"
          />
        ) : (
          <div className="w-64 h-64 mx-auto bg-slate-100 animate-pulse rounded-xl" />
        )}

        <div className="space-y-1.5">
          <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-1000"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs font-bold text-slate-700">
            <span className="inline-flex items-center gap-1">
              <RefreshCw className="h-3.5 w-3.5 text-emerald-700" /> Refreshes in {secondsLeft}s
            </span>
            <span className="inline-flex items-center gap-1 font-mono">
              <Clock className="h-3.5 w-3.5 text-amber-700" /> {lagosTime || 'WAT'}
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-emerald-300">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4" /> Screenshot-Proof Rotating QR
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4" /> GPS Campus Verified
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4" /> 1-Phone Device Lock
        </span>
      </div>
    </div>
  );
}
