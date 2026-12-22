import Link from 'next/link';
import { isCurrentUserSuperAdmin } from '@/lib/auth/session';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { formatLagosDate } from '@/lib/format';
import { setSchoolLifecycleStatusAction } from '@/app/actions/admin';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { StaffLoginCard } from '@/components/admin/StaffLoginCard';

export const dynamic = 'force-dynamic';

export default async function SuperAdminPage() {
  const superAdmin = await isCurrentUserSuperAdmin();

  if (!superAdmin) {
    return (
      <div className="min-h-screen bg-slate-950 px-4 py-16 text-slate-900">
        <div className="mx-auto max-w-md mb-6 text-center text-amber-300">
          <h1 className="font-serif text-3xl font-bold">Platform Super Admin</h1>
          <p className="text-xs text-slate-400 mt-1">Sign in with a platform_admins account.</p>
        </div>
        <StaffLoginCard />
      </div>
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: schools } = await admin
    .from('schools')
    .select('id, name, secondary_name, slug, status, renews_on, created_at')
    .order('created_at', { ascending: false })
    .limit(100);

  return (
    <div className="min-h-screen bg-[#faf7f0] px-4 py-12">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Badge variant="gold">Platform Owner</Badge>
            <h1 className="font-serif text-3xl font-bold mt-1">Super Admin — Tenant Registry</h1>
            <p className="text-xs text-slate-600">
              Onboard schools via <code>npm run onboard-school -- ./schools/&lt;slug&gt;.json</code> and manage school lifecycle statuses. Impersonation is disabled by policy.
            </p>
          </div>
          <Link href="/" className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">
            Platform Home
          </Link>
        </div>

        <div className="grid gap-4">
          {(schools ?? []).map((school) => (
            <Card key={school.id} className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <strong className="text-lg">{school.name}</strong>
                  <Badge variant={school.status === 'active' ? 'emerald' : school.status === 'suspended' ? 'urgent' : 'gold'}>
                    {school.status}
                  </Badge>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Slug: <code>{school.slug}</code> • Created {formatLagosDate(school.created_at)}
                  {school.renews_on ? ` • Renews ${formatLagosDate(school.renews_on)}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/s/${school.slug}`}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
                >
                  Open Site ↗
                </Link>
                <form action="/api/super-admin/select-school" method="POST">
                  <input type="hidden" name="slug" value={school.slug} />
                  <button
                    type="submit"
                    className="rounded-lg border border-amber-500/60 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
                  >
                    Open Admin →
                  </button>
                </form>
                <form
                  action={async () => {
                    'use server';
                    await setSchoolLifecycleStatusAction(
                      school.id,
                      school.status === 'suspended' ? 'active' : 'suspended'
                    );
                  }}
                >
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-semibold text-amber-300 cursor-pointer"
                  >
                    {school.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                  </button>
                </form>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
