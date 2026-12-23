import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { getStaffContext } from '@/lib/auth/session';
import { LiveKioskClient } from '@/components/attendance/LiveKioskClient';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export const dynamic = 'force-dynamic';

export default async function SchoolGateKioskPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await getCurrentSchool(slug);
  if (!ctx) notFound();

  const staff = await getStaffContext(slug);
  if (!staff) {
    return (
      <div className="min-h-screen bg-[#0D1017] px-4 py-16 flex items-center justify-center">
        <Card className="max-w-md w-full p-6 text-center space-y-4">
          <Badge variant="gold">Gate Kiosk Display</Badge>
          <h1 className="font-serif text-2xl font-bold">{ctx.school.name}</h1>
          <p className="text-sm text-slate-600">
            Sign in with a staff or school admin account on this gate tablet/laptop to display the
            live rotating QR code.
          </p>
          <Link
            href={`/admin?next=${encodeURIComponent(`/s/${ctx.school.slug}/kiosk`)}`}
            className="inline-block w-full rounded-xl bg-slate-950 px-5 py-3 text-sm font-bold text-amber-300"
          >
            Staff Sign In to Open Kiosk
          </Link>
        </Card>
      </div>
    );
  }

  return <LiveKioskClient schoolSlug={ctx.school.slug} schoolName={ctx.school.name} />;
}
