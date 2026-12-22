import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export default function PlatformRootPage() {
  return (
    <div className="min-h-screen bg-[#0D1017] text-slate-100 flex flex-col justify-center px-4 py-16">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="space-y-4">
          <Badge variant="gold">Multi-Tenant School Website Platform</Badge>
          <h1 className="font-serif text-4xl sm:text-5xl font-bold text-white leading-tight">
            One Platform. Every School. Strict Tenant Isolation.
          </h1>
          <p className="text-slate-300 max-w-2xl text-base sm:text-lg">
            Powered by Next.js App Router, Supabase Postgres with Row Level Security, Paystack/Monnify payments,
            and a built-in Result Checker, CBT, e-Learning, and Bursary portal.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="bg-slate-900/90 border-amber-500/30 text-slate-100">
            <h2 className="font-semibold text-amber-300 mb-2">School Sites</h2>
            <p className="text-sm text-slate-300 mb-4">
              Visit any onboarded school via its custom domain, subdomain, or <code>/s/[slug]</code> route.
            </p>
            <Link
              href="/s/golden-triumphant"
              className="inline-block rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
            >
              Preview School #1 →
            </Link>
          </Card>

          <Card className="bg-slate-900/90 border-amber-500/30 text-slate-100">
            <h2 className="font-semibold text-amber-300 mb-2">Staff Admin</h2>
            <p className="text-sm text-slate-300 mb-4">
              School staff sign in to manage daily notices, gallery uploads, admissions, fees, and portal links.
            </p>
            <Link
              href="/admin"
              className="inline-block rounded-lg border border-amber-400/50 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-amber-400/10"
            >
              Open Staff Admin →
            </Link>
          </Card>

          <Card className="bg-slate-900/90 border-amber-500/30 text-slate-100">
            <h2 className="font-semibold text-amber-300 mb-2">Platform Super Admin</h2>
            <p className="text-sm text-slate-300 mb-4">
              Onboard new schools, manage domains, and monitor subscription statuses across tenants.
            </p>
            <Link
              href="/super-admin"
              className="inline-block rounded-lg border border-white/25 px-3 py-2 text-xs font-bold text-white hover:bg-white/10"
            >
              Open Super Admin →
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
