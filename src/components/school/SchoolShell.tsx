import Link from 'next/link';
import type { SchoolContext } from '@/types/database';
import { getPublicAssetUrl } from '@/lib/tenant/resolve';
import { schoolPortalProvider } from '@/lib/portal';
import { isWhiteLabelTier } from '@/lib/billing/pricing';
import { PwaInstallPrompt } from '@/components/pwa/PwaInstallPrompt';

interface SchoolShellProps {
  ctx: SchoolContext;
  programs: Array<{ slug: string; title: string }>;
  children: React.ReactNode;
}

export function SchoolShell({ ctx, programs, children }: SchoolShellProps) {
  const { school, settings } = ctx;
  const basePath = `/s/${school.slug}`;
  const logoUrl = getPublicAssetUrl(settings.logo_path);

  const primary = settings.colors?.primary || '#C89B3C';
  const primaryLight = settings.colors?.primaryLight || '#E7C873';
  const surfaceDark = settings.colors?.surfaceDark || '#0D1017';
  const surfaceLight = settings.colors?.surfaceLight || '#FAF7F0';

  const resultUrl = schoolPortalProvider.getResultCheckerPath(ctx);
  const cbtUrl = schoolPortalProvider.getCbtPath(ctx);

  const socials = Object.entries(settings.social_links ?? {}).filter(
    ([, value]) => typeof value === 'string' && value.trim().length > 0
  );

  return (
    <div style={{ backgroundColor: surfaceLight }} className="min-h-screen flex flex-col">
      {/* Top Portal & Admissions Bar */}
      <div style={{ backgroundColor: '#080a0f', borderBottom: `1px solid ${primary}40` }} className="text-xs text-slate-300">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2">
          <span style={{ color: primaryLight }} className="font-semibold">
            {settings.tagline || school.name}
          </span>
          <div className="flex flex-wrap items-center gap-4">
            {resultUrl && (
              <Link href={resultUrl} className="hover:text-white">
                Result Checker
              </Link>
            )}
            {cbtUrl && (
              <Link href={cbtUrl} className="hover:text-white">
                CBT Exams
              </Link>
            )}
            <Link href={`${basePath}/portal#fees`} className="hover:text-white">
              Pay Fees
            </Link>
            <Link href="/admin" className="hover:text-white font-medium" style={{ color: primaryLight }}>
              Staff Admin
            </Link>
          </div>
        </div>
      </div>

      {/* Main Sticky Header */}
      <header
        style={{ backgroundColor: surfaceDark, borderBottom: `1px solid ${primary}45` }}
        className="sticky top-0 z-40 text-white backdrop-blur"
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5">
          <Link href={basePath} className="flex items-center gap-3 min-w-0">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={`${school.name} logo`}
                className="h-12 w-12 rounded-xl object-cover shrink-0"
                style={{ border: `1.5px solid ${primary}` }}
              />
            ) : (
              <div
                className="grid h-12 w-12 shrink-0 place-items-center rounded-xl font-serif text-xl font-bold text-slate-950"
                style={{ backgroundColor: primary }}
              >
                {school.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <span
                className="block truncate font-serif text-lg sm:text-xl font-bold leading-tight"
                style={{ color: primaryLight }}
              >
                {school.name}
              </span>
              {school.secondary_name && (
                <span className="block truncate text-[11px] uppercase tracking-wider text-slate-300">
                  &amp; {school.secondary_name}
                </span>
              )}
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-1 text-sm font-medium">
            <Link href={basePath} className="rounded-lg px-3 py-2 text-slate-200 hover:bg-white/10">
              Home
            </Link>
            <Link href={`${basePath}/about`} className="rounded-lg px-3 py-2 text-slate-200 hover:bg-white/10">
              About
            </Link>
            {programs.slice(0, 3).map((prog) => (
              <Link
                key={prog.slug}
                href={`${basePath}/programs/${prog.slug}`}
                className="rounded-lg px-3 py-2 text-slate-200 hover:bg-white/10"
              >
                {prog.title}
              </Link>
            ))}
            <Link href={`${basePath}/admissions`} className="rounded-lg px-3 py-2 text-slate-200 hover:bg-white/10">
              Admissions
            </Link>
            <Link href={`${basePath}/portal`} className="rounded-lg px-3 py-2 text-slate-200 hover:bg-white/10">
              Portal &amp; Fees
            </Link>
            <Link href={`${basePath}/notices`} className="rounded-lg px-3 py-2 text-slate-200 hover:bg-white/10">
              Notices
            </Link>
            <Link href={`${basePath}/gallery`} className="rounded-lg px-3 py-2 text-slate-200 hover:bg-white/10">
              Gallery
            </Link>
            <Link href={`${basePath}/contact`} className="rounded-lg px-3 py-2 text-slate-200 hover:bg-white/10">
              Contact
            </Link>
          </nav>

          <Link
            href={`${basePath}/admissions`}
            className="rounded-lg px-4 py-2 text-xs sm:text-sm font-bold text-slate-950 shadow-sm shrink-0"
            style={{ backgroundColor: primaryLight }}
          >
            Apply Now
          </Link>
        </div>

        {/* Mobile quick nav */}
        <div className="flex lg:hidden overflow-x-auto gap-2 border-t border-white/10 px-4 py-2 text-xs">
          <Link href={basePath} className="whitespace-nowrap px-2 py-1 text-slate-200">Home</Link>
          <Link href={`${basePath}/about`} className="whitespace-nowrap px-2 py-1 text-slate-200">About</Link>
          {programs.map((prog) => (
            <Link key={prog.slug} href={`${basePath}/programs/${prog.slug}`} className="whitespace-nowrap px-2 py-1 text-slate-200">
              {prog.title}
            </Link>
          ))}
          <Link href={`${basePath}/admissions`} className="whitespace-nowrap px-2 py-1 text-slate-200">Admissions</Link>
          <Link href={`${basePath}/portal`} className="whitespace-nowrap px-2 py-1 text-slate-200">Portal &amp; Fees</Link>
          <Link href={`${basePath}/notices`} className="whitespace-nowrap px-2 py-1 text-slate-200">Notices</Link>
          <Link href={`${basePath}/gallery`} className="whitespace-nowrap px-2 py-1 text-slate-200">Gallery</Link>
          <Link href={`${basePath}/contact`} className="whitespace-nowrap px-2 py-1 text-slate-200">Contact</Link>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer
        style={{ backgroundColor: surfaceDark, borderTop: `3px solid ${primary}` }}
        className="text-slate-300"
      >
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-4">
          <div className="md:col-span-1">
            <strong className="font-serif text-xl block" style={{ color: primaryLight }}>
              {school.name}
            </strong>
            {school.secondary_name && (
              <span className="text-xs text-slate-400 block mb-2">&amp; {school.secondary_name}</span>
            )}
            {settings.motto && (
              <p className="italic text-sm mb-3" style={{ color: primaryLight }}>
                &ldquo;{settings.motto}&rdquo;
              </p>
            )}
            <p className="text-xs text-slate-400">{settings.same_campus_note || settings.campus_address}</p>
            {socials.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {socials.map(([platform, url]) => (
                  <a
                    key={platform}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border border-white/20 px-3 py-1 text-xs capitalize hover:border-amber-400 hover:text-white"
                  >
                    {platform}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: primaryLight }}>
              Academics
            </h4>
            <ul className="space-y-2 text-sm">
              <li><Link href={`${basePath}/about`} className="hover:text-white">About &amp; Leadership</Link></li>
              {programs.map((p) => (
                <li key={p.slug}>
                  <Link href={`${basePath}/programs/${p.slug}`} className="hover:text-white">{p.title}</Link>
                </li>
              ))}
              <li><Link href={`${basePath}/admissions`} className="hover:text-white">Online Admissions</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: primaryLight }}>
              Portals &amp; Updates
            </h4>
            <ul className="space-y-2 text-sm">
              <li><Link href={`${basePath}/portal#results`} className="hover:text-white">Result Checker</Link></li>
              <li><Link href={`${basePath}/portal#cbt`} className="hover:text-white">CBT Exams &amp; Tests</Link></li>
              <li><Link href={`${basePath}/portal#fees`} className="hover:text-white">School Fees Payment</Link></li>
              <li><Link href={`${basePath}/notices`} className="hover:text-white">Daily Notice Board</Link></li>
              <li><Link href={`${basePath}/gallery`} className="hover:text-white">Photo Gallery</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: primaryLight }}>
              Contact
            </h4>
            <ul className="space-y-2 text-sm">
              {settings.campus_address && <li>{settings.campus_address}</li>}
              {settings.phone_primary && <li>Phone: {settings.phone_primary}</li>}
              {settings.contact_email && (
                <li>
                  School Email:{' '}
                  <a href={`mailto:${settings.contact_email}`} className="underline hover:text-white">
                    {settings.contact_email}
                  </a>
                </li>
              )}
              {settings.leadership_email && (
                <li>
                  Proprietress:{' '}
                  <a href={`mailto:${settings.leadership_email}`} className="underline hover:text-white">
                    {settings.leadership_email}
                  </a>
                </li>
              )}
              <li className="pt-2">
                <Link href="/admin" style={{ color: primaryLight }} className="font-semibold hover:underline">
                  Staff Admin Login →
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 px-4 text-center text-xs text-slate-400 space-y-1">
          <div>
            © {new Date().getFullYear()} {school.name}. Built-in Digital School Portal &amp; Bursary.
          </div>
          {!isWhiteLabelTier(settings.portal_toggles) && (
            <div>
              <Link
                href="/onboard"
                className="text-amber-300/90 hover:text-amber-200 font-medium hover:underline"
              >
                Powered by Apexium School OS — Launch your school free for 90 days →
              </Link>
            </div>
          )}
        </div>
      </footer>

      {settings.whatsapp_number && (
        <a
          href={`https://wa.me/${settings.whatsapp_number.replace(/[^\d]/g, '')}?text=${encodeURIComponent(`Hello ${school.name}, I would like to make an inquiry.`)}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on WhatsApp"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-3 text-xs font-bold text-white shadow-xl hover:bg-emerald-700 transition print:hidden"
        >
          <span>WhatsApp Us</span>
        </a>
      )}
      <PwaInstallPrompt />
    </div>
  );
}
