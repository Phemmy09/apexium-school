import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ShieldCheck, LogIn } from 'lucide-react';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { getStaffContext } from '@/lib/auth/session';
import { extractAttendanceConfig } from '@/lib/attendance/security';
import { CheckInClient } from '@/components/attendance/CheckInClient';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export const dynamic = 'force-dynamic';

export default async function SchoolCheckInPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mode?: string; token?: string; room?: string }>;
}) {
  const { slug } = await params;
  const { mode = 'gate', token = '', room = '' } = await searchParams;
  const ctx = await getCurrentSchool(slug);
  if (!ctx) notFound();

  const staff = await getStaffContext(slug);
  const config = extractAttendanceConfig(ctx.settings.portal_toggles);

  const query = new URLSearchParams();
  query.set('mode', mode === 'room' ? 'room' : 'gate');
  if (token) query.set('token', token);
  if (room) query.set('room', room);
  const returnPath = `/s/${ctx.school.slug}/check-in?${query.toString()}`;

  return (
    <div className="min-h-screen bg-[#0D1017] px-4 py-12 flex items-center justify-center">
      {staff ? (
        <CheckInClient
          schoolSlug={ctx.school.slug}
          schoolName={ctx.school.name}
          mode={mode === 'room' ? 'room' : 'gate'}
          rotatingToken={token}
          roomId={room}
          enforceGeofence={config.enforce_geofence}
        />
      ) : (
        <Card className="max-w-md w-full p-6 sm:p-8 text-center space-y-5">
          <div>
            <Badge variant="gold">Smart Attendance Verification</Badge>
            <h1 className="font-serif text-2xl font-bold text-slate-950 mt-2">{ctx.school.name}</h1>
            <p className="text-sm text-slate-600 mt-1">
              Sign in to automatically mark your attendance. If you are new staff, create an account
              and request approval from the Super Admin.
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 flex items-center justify-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
            Protected by GPS geofencing, rotating QR &amp; 1-device lock
          </div>
          <div className="space-y-2.5">
            <Link
              href={`/admin?next=${encodeURIComponent(returnPath)}`}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-bold text-amber-300 hover:bg-slate-800"
            >
              <LogIn className="h-4 w-4" /> Sign In to Mark Present
            </Link>
            <Link
              href={`/admin?next=${encodeURIComponent(returnPath)}`}
              className="inline-block w-full rounded-xl border border-slate-300 px-5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
            >
              New Staff? Create Account
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}
