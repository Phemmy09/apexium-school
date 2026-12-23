'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, MapPin, ShieldAlert, Loader2, LogOut } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface CheckInSuccess {
  action: 'clock_in' | 'clock_out' | 'already_checked_in';
  person_name: string;
  role_title: string;
  status: 'on_time' | 'late';
  time_label: string;
  date_iso: string;
  room_name?: string;
  distance_meters: number | null;
  device_newly_bound: boolean;
}

export function CheckInClient({
  schoolSlug,
  schoolName,
  mode,
  rotatingToken,
  roomId,
  enforceGeofence,
}: {
  schoolSlug: string;
  schoolName: string;
  mode: 'gate' | 'room';
  rotatingToken: string;
  roomId: string;
  enforceGeofence: boolean;
}) {
  const [phase, setPhase] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [statusMessage, setStatusMessage] = useState('Verifying location & device security...');
  const [result, setResult] = useState<CheckInSuccess | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const runCheckIn = useCallback(async () => {
    setPhase('verifying');
    setErrorMsg('');
    setStatusMessage(
      enforceGeofence
        ? 'Checking your live GPS position on campus...'
        : 'Confirming your device and recording attendance...'
    );

    let coords: { lat?: number; lng?: number; accuracy?: number } = {};
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 12000,
            maximumAge: 0,
          });
        });
        coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
      } catch {
        if (enforceGeofence) {
          setPhase('error');
          setErrorMsg(
            'GPS location permission is required to verify you are inside the school campus. Please enable Location in your browser settings and tap Retry.'
          );
          return;
        }
      }
    } else if (enforceGeofence) {
      setPhase('error');
      setErrorMsg('Your browser does not support GPS verification. Please use a modern mobile browser.');
      return;
    }

    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const deviceLabel = /iPhone/i.test(ua)
      ? 'iPhone'
      : /iPad/i.test(ua)
        ? 'iPad'
        : /Android/i.test(ua)
          ? 'Android Phone'
          : 'Computer / Browser';

    try {
      const res = await fetch('/api/attendance/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_slug: schoolSlug,
          mode,
          rotating_token: rotatingToken || '',
          ...(roomId ? { room_id: roomId } : {}),
          ...coords,
          device_label: deviceLabel,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: CheckInSuccess;
        error?: { message: string };
      };

      if (!res.ok || !json.ok || !json.data) {
        setPhase('error');
        setErrorMsg(json.error?.message || 'Check-in could not be verified.');
        return;
      }

      setResult(json.data);
      setPhase('success');
    } catch {
      setPhase('error');
      setErrorMsg('Network error while marking attendance. Please retry.');
    }
  }, [enforceGeofence, mode, roomId, rotatingToken, schoolSlug]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runCheckIn();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [runCheckIn]);

  return (
    <Card className="max-w-md w-full p-6 sm:p-8 text-center space-y-5">
      <div>
        <Badge variant="gold">{mode === 'room' ? 'Classroom Check-In' : 'Gate Smart Attendance'}</Badge>
        <h1 className="font-serif text-2xl font-bold text-slate-950 mt-2">{schoolName}</h1>
      </div>

      {phase === 'verifying' && (
        <div className="py-6 space-y-3">
          <Loader2 className="h-10 w-10 mx-auto animate-spin text-amber-600" />
          <p className="text-sm font-medium text-slate-700">{statusMessage}</p>
        </div>
      )}

      {phase === 'success' && result && (
        <div className="space-y-4">
          <div
            className={`h-16 w-16 mx-auto rounded-full grid place-items-center ${
              result.action === 'clock_out'
                ? 'bg-sky-100 text-sky-700'
                : result.status === 'late'
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-emerald-100 text-emerald-700'
            }`}
          >
            {result.action === 'clock_out' ? (
              <LogOut className="h-8 w-8" />
            ) : result.status === 'late' ? (
              <Clock className="h-8 w-8" />
            ) : (
              <CheckCircle2 className="h-8 w-8" />
            )}
          </div>

          <div>
            <h2 className="font-bold text-xl text-slate-950">
              {result.action === 'clock_out'
                ? 'Clocked Out Successfully'
                : result.action === 'already_checked_in'
                  ? 'Already Marked Present Today'
                  : result.status === 'late'
                    ? 'Marked Present (Late)'
                    : 'Marked Present (On Time)'}
            </h2>
            <p className="text-sm text-slate-700 mt-1">
              <strong>{result.person_name}</strong> — {result.role_title}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {result.time_label} (Lagos Time) • {result.date_iso}
              {result.room_name ? ` • ${result.room_name}` : ''}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 space-y-1">
            {result.distance_meters !== null && (
              <div className="flex items-center justify-center gap-1.5 text-emerald-700 font-medium">
                <MapPin className="h-3.5 w-3.5" /> Verified on campus (~{result.distance_meters}m from gate)
              </div>
            )}
            {result.device_newly_bound && (
              <div className="text-amber-800 font-medium">
                This phone is now locked to your account for future clock-ins.
              </div>
            )}
          </div>

          <Link
            href="/admin"
            className="inline-block w-full rounded-xl bg-slate-950 px-5 py-3 text-sm font-bold text-amber-300 hover:bg-slate-800"
          >
            Open Staff Dashboard
          </Link>
        </div>
      )}

      {phase === 'error' && (
        <div className="space-y-4">
          <div className="h-14 w-14 mx-auto rounded-full bg-red-100 text-red-700 grid place-items-center">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
            {errorMsg}
          </div>
          <Button type="button" onClick={() => void runCheckIn()} className="w-full">
            Retry Verification
          </Button>
          <Link href="/admin" className="block text-xs font-semibold text-slate-600 hover:underline">
            Return to Admin Dashboard
          </Link>
        </div>
      )}
    </Card>
  );
}
