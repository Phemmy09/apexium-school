import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { PublicOnboardForm } from '@/components/platform/PublicOnboardForm';
import { getPublicEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export default function OnboardSchoolPage() {
  const pub = getPublicEnv();
  const domain = pub.NEXT_PUBLIC_PLATFORM_DOMAIN || 'school.apexium.com.ng';

  return (
    <div className="min-h-screen bg-[#0D1017] text-slate-100 py-10 px-4 sm:py-16">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-300 hover:text-amber-200"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Apexium Home
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
            <ShieldCheck className="h-4 w-4" /> Fully Isolated Multi-School Platform
          </span>
        </div>

        <PublicOnboardForm platformDomain={domain} />

        <div className="text-center text-xs text-slate-400 space-y-1.5">
          <p>
            Already have an account?{' '}
            <Link href="/admin" className="text-amber-300 font-semibold hover:underline">
              Sign in to your Staff Admin Dashboard
            </Link>
            . Want to see a live campus first?{' '}
            <Link href="/s/golden-triumphant" className="text-amber-300 font-semibold hover:underline">
              Explore Golden Triumphant School
            </Link>
            .
          </p>
          <p>
            Need help onboarding?{' '}
            <a
              href="https://wa.me/14245460129?text=Hello%20Apexium%20School%20OS%2C%20I%20would%20like%20help%20onboarding%20my%20school."
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-400 font-semibold hover:underline"
            >
              WhatsApp +1 424 546 0129
            </a>{' '}
            or email{' '}
            <a href="mailto:info@apexium.com.ng" className="text-amber-300 font-semibold hover:underline">
              info@apexium.com.ng
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
