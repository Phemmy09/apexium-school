import Link from 'next/link';
import type { SchoolContext } from '@/types/database';
import { getPublicAssetUrl } from '@/lib/tenant/resolve';
import { schoolPortalProvider } from '@/lib/portal';
import { isWhiteLabelTier } from '@/lib/billing/pricing';

interface SchoolShellProps {
  ctx: SchoolContext;
  programs: Array<{ slug: string; title: string }>;
  children: React.ReactNode;
}

export function SchoolShell({ ctx, programs, children }: SchoolShellProps) {
  const { school, settings } = ctx;
  const basePath = `/s/${school.slug}`;
  const logoUrl = getPublicAssetUrl(settings.logo_path);

  const surfaceDark =
    settings.colors?.surfaceDark && settings.colors.surfaceDark !== '#0D1017'
      ? settings.colors.surfaceDark
      : '#132238';
  const accentClaret =
    settings.colors?.primary && settings.colors.primary !== '#C89B3C'
      ? settings.colors.primary
      : '#9E2A4B';
  const brass = '#C4A56A';
  const surfaceLight =
    settings.colors?.surfaceLight && settings.colors.surfaceLight !== '#FAF7F0'
      ? settings.colors.surfaceLight
      : '#F6F4EF';

  const resultUrl = schoolPortalProvider.getResultCheckerPath(ctx);
  const cbtUrl = schoolPortalProvider.getCbtPath(ctx);

  const socials = Object.entries(settings.social_links ?? {}).filter(
    ([, value]) => typeof value === 'string' && value.trim().length > 0
  );

  return (
    <div style={{ backgroundColor: surfaceLight }} className="min-h-screen flex flex-col text-[#1D2430]">
      {/* Slim Heritage Utility Bar */}
      <div className="print:hidden bg-[#0E1A2B] border-b border-white/10 text-[10px] uppercase tracking-[0.18em] text-white/75">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-end gap-5 px-4 py-2">
          <Link href={`${basePath}/admissions`} className="hover:text-white transition-colors">
            Admissions
          </Link>
          {resultUrl && (
            <Link href={resultUrl} className="hover:text-white transition-colors">
              Result Checker
            </Link>
          )}
          {cbtUrl && (
            <Link href={cbtUrl} className="hover:text-white transition-colors">
              Examinations
            </Link>
          )}
          <Link href={`${basePath}/portal#fees`} className="hover:text-white transition-colors">
            School Fees
          </Link>
          <Link href="/admin" className="text-[#E6D6B8] hover:text-white transition-colors">
            Staff Portal
          </Link>
        </div>
      </div>

      {/* Main Editorial Header */}
      <header
        style={{ backgroundColor: surfaceDark }}
        className="print:hidden sticky top-0 z-40 border-b border-white/10 text-white"
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
          <Link href={basePath} className="flex items-center gap-3.5 min-w-0">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={`${school.name} crest`}
                className="h-11 w-11 object-cover shrink-0 bg-white/5"
                style={{ border: `1px solid ${brass}99` }}
              />
            ) : (
              <div
                className="grid h-11 w-11 shrink-0 place-items-center font-serif text-lg font-medium text-white"
                style={{ border: `1px solid ${brass}` }}
              >
                {school.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <span className="block truncate font-serif text-xl sm:text-2xl font-normal tracking-wide leading-tight text-white">
                {school.name}
              </span>
              {school.secondary_name && (
                <span
                  className="block truncate text-[10px] uppercase tracking-[0.2em] mt-0.5"
                  style={{ color: brass }}
                >
                  &amp; {school.secondary_name}
                </span>
              )}
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-5 text-[11px] uppercase tracking-[0.16em] text-white/85">
            <Link href={`${basePath}/about`} className="hover:text-white border-b border-transparent hover:border-white/70 pb-0.5 transition-colors">
              About
            </Link>
            {programs.slice(0, 3).map((prog) => (
              <Link
                key={prog.slug}
                href={`${basePath}/programs/${prog.slug}`}
                className="whitespace-nowrap hover:text-white border-b border-transparent hover:border-white/70 pb-0.5 transition-colors"
              >
                {prog.title.split('(')[0]?.trim() || prog.title}
              </Link>
            ))}
            <Link href={`${basePath}/admissions`} className="hover:text-white border-b border-transparent hover:border-white/70 pb-0.5 transition-colors">
              Admissions
            </Link>
            <Link href={`${basePath}/portal`} className="hover:text-white border-b border-transparent hover:border-white/70 pb-0.5 transition-colors">
              Portal
            </Link>
            <Link href={`${basePath}/notices`} className="hover:text-white border-b border-transparent hover:border-white/70 pb-0.5 transition-colors">
              Notices
            </Link>
            <Link href={`${basePath}/gallery`} className="hover:text-white border-b border-transparent hover:border-white/70 pb-0.5 transition-colors">
              Gallery
            </Link>
            <Link href={`${basePath}/contact`} className="hover:text-white border-b border-transparent hover:border-white/70 pb-0.5 transition-colors">
              Contact
            </Link>
          </nav>

          <Link
            href={`${basePath}/admissions`}
            className="border border-white/70 px-5 py-2 text-[11px] uppercase tracking-[0.18em] text-white hover:bg-white hover:text-[#132238] transition-colors shrink-0"
          >
            Apply
          </Link>
        </div>

        {/* Mobile Nav Strip */}
        <div className="flex lg:hidden overflow-x-auto gap-5 border-t border-white/10 px-4 py-2.5 text-[10px] uppercase tracking-[0.16em] text-white/80">
          <Link href={basePath} className="whitespace-nowrap hover:text-white">Home</Link>
          <Link href={`${basePath}/about`} className="whitespace-nowrap hover:text-white">About</Link>
          {programs.map((prog) => (
            <Link
              key={prog.slug}
              href={`${basePath}/programs/${prog.slug}`}
              className="whitespace-nowrap hover:text-white"
            >
              {prog.title.split('(')[0]?.trim() || prog.title}
            </Link>
          ))}
          <Link href={`${basePath}/admissions`} className="whitespace-nowrap hover:text-white">Admissions</Link>
          <Link href={`${basePath}/portal`} className="whitespace-nowrap hover:text-white">Portal</Link>
          <Link href={`${basePath}/notices`} className="whitespace-nowrap hover:text-white">Notices</Link>
          <Link href={`${basePath}/gallery`} className="whitespace-nowrap hover:text-white">Gallery</Link>
          <Link href={`${basePath}/contact`} className="whitespace-nowrap hover:text-white">Contact</Link>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      {/* Classic Heritage Footer */}
      <footer
        className="print:hidden bg-[#0F1B2D] text-white/80"
        style={{ borderTop: `2px solid ${accentClaret}` }}
      >
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-4">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              {logoUrl && (
                <img
                  src={logoUrl}
                  alt={`${school.name} crest`}
                  className="h-10 w-10 object-cover shrink-0"
                  style={{ border: `1px solid ${brass}80` }}
                />
              )}
              <div>
                <strong className="font-serif text-xl font-normal block text-white leading-tight">
                  {school.name}
                </strong>
                {school.secondary_name && (
                  <span
                    className="text-[10px] uppercase tracking-[0.18em] block mt-0.5"
                    style={{ color: brass }}
                  >
                    &amp; {school.secondary_name}
                  </span>
                )}
              </div>
            </div>
            {settings.motto && (
              <p className="font-serif italic text-base text-[#E6D6B8]">
                {settings.motto}
              </p>
            )}
            {settings.campus_address && (
              <p className="text-xs leading-relaxed text-white/65">{settings.campus_address}</p>
            )}
            {socials.length > 0 && (
              <div className="pt-1 flex flex-wrap gap-4 text-[11px] uppercase tracking-[0.14em]">
                {socials.map(([platform, url]) => (
                  <a
                    key={platform}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-white/70 hover:text-white border-b border-transparent hover:border-white/60 pb-0.5 capitalize"
                  >
                    {platform}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div>
            <h4
              className="text-[10px] uppercase tracking-[0.2em] mb-4 font-semibold"
              style={{ color: brass }}
            >
              The School
            </h4>
            <ul className="space-y-2.5 text-sm text-white/75">
              <li>
                <Link href={`${basePath}/about`} className="hover:text-white transition-colors">
                  About &amp; Leadership
                </Link>
              </li>
              {programs.map((p) => (
                <li key={p.slug}>
                  <Link href={`${basePath}/programs/${p.slug}`} className="hover:text-white transition-colors">
                    {p.title}
                  </Link>
                </li>
              ))}
              <li>
                <Link href={`${basePath}/admissions`} className="hover:text-white transition-colors">
                  Admissions
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4
              className="text-[10px] uppercase tracking-[0.2em] mb-4 font-semibold"
              style={{ color: brass }}
            >
              Parents &amp; Pupils
            </h4>
            <ul className="space-y-2.5 text-sm text-white/75">
              <li>
                <Link href={`${basePath}/portal`} className="hover:text-white transition-colors">
                  Parent &amp; Student Portal
                </Link>
              </li>
              <li>
                <Link href={`${basePath}/portal#results`} className="hover:text-white transition-colors">
                  Result Checker
                </Link>
              </li>
              <li>
                <Link href={`${basePath}/portal#cbt`} className="hover:text-white transition-colors">
                  Examinations
                </Link>
              </li>
              <li>
                <Link href={`${basePath}/portal#fees`} className="hover:text-white transition-colors">
                  School Fees
                </Link>
              </li>
              <li>
                <Link href={`${basePath}/notices`} className="hover:text-white transition-colors">
                  News &amp; Notices
                </Link>
              </li>
              <li>
                <Link href={`${basePath}/gallery`} className="hover:text-white transition-colors">
                  Gallery
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4
              className="text-[10px] uppercase tracking-[0.2em] mb-4 font-semibold"
              style={{ color: brass }}
            >
              Contact
            </h4>
            <ul className="space-y-2.5 text-sm text-white/75">
              {settings.phone_primary && <li>{settings.phone_primary}</li>}
              {settings.contact_email && (
                <li>
                  <a href={`mailto:${settings.contact_email}`} className="hover:text-white underline underline-offset-4 decoration-white/30">
                    {settings.contact_email}
                  </a>
                </li>
              )}
              {settings.leadership_email && settings.leadership_email !== settings.contact_email && (
                <li>
                  <a href={`mailto:${settings.leadership_email}`} className="hover:text-white underline underline-offset-4 decoration-white/30">
                    {settings.leadership_email}
                  </a>
                </li>
              )}
              {settings.whatsapp_number && (
                <li>
                  <a
                    href={`https://wa.me/${settings.whatsapp_number.replace(/[^\d]/g, '')}?text=${encodeURIComponent(`Hello ${school.name}, I would like to make an inquiry.`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white underline underline-offset-4 decoration-white/30"
                  >
                    WhatsApp Admissions
                  </a>
                </li>
              )}
              <li className="pt-2">
                <Link
                  href="/admin"
                  className="text-xs uppercase tracking-[0.16em] text-[#E6D6B8] hover:text-white border-b border-[#E6D6B8]/40 pb-0.5"
                >
                  Staff Portal
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 py-5 px-4 text-center text-[11px] tracking-[0.08em] text-white/50">
          <span>
            &copy; {new Date().getFullYear()} {school.name}. All rights reserved.
          </span>
          {!isWhiteLabelTier(settings.portal_toggles) && (
            <span className="ml-3">
              &middot;{' '}
              <Link href="/" className="hover:text-white/80 transition-colors">
                Apexium
              </Link>
            </span>
          )}
        </div>
      </footer>
    </div>
  );
}
