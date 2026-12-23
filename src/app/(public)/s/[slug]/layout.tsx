import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCurrentSchool, getPublicAssetUrl } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';
import { SchoolShell } from '@/components/school/SchoolShell';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const ctx = await getCurrentSchool(slug);
  if (!ctx) return { title: 'School Site' };

  const title = ctx.school.secondary_name
    ? `${ctx.school.name} & ${ctx.school.secondary_name}`
    : ctx.school.name;
  const description =
    ctx.settings.tagline ||
    ctx.settings.mission ||
    ctx.settings.motto ||
    `${ctx.school.name} — Online admissions, student portal, results, CBT, and school fees.`;
  const logoUrl = getPublicAssetUrl(ctx.settings.logo_path);

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      ...(logoUrl ? { images: [{ url: logoUrl, alt: ctx.school.name }] } : {}),
    },
  };
}

export default async function SchoolSiteLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await getCurrentSchool(slug);

  if (!ctx) {
    notFound();
  }

  // CLAUDE.md Section 5.1: Suspended/cancelled schools show a polite unavailable page
  if (ctx.school.status !== 'active' && ctx.school.status !== 'trial') {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-950 text-slate-100 p-6 text-center">
        <div className="max-w-md space-y-3 rounded-2xl border border-amber-500/30 bg-slate-900 p-8">
          <h1 className="font-serif text-3xl font-bold text-amber-300">{ctx.school.name}</h1>
          <p className="text-sm text-slate-300">
            This school website is temporarily unavailable. Please contact the school office directly for assistance.
          </p>
        </div>
      </div>
    );
  }

  const { client, schoolId } = await getDbForSchool(ctx.school.id);
  const { data: programs } = await client
    .from('programs')
    .select('slug, title')
    .eq('school_id', schoolId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .limit(10);

  return (
    <SchoolShell ctx={ctx} programs={programs ?? []}>
      {children}
    </SchoolShell>
  );
}
