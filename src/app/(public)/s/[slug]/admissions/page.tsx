import { notFound } from 'next/navigation';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';
import { Badge } from '@/components/ui/badge';
import { AdmissionsClient } from '@/components/school/AdmissionsClient';

export const revalidate = 60;

export default async function AdmissionsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await getCurrentSchool(slug);
  if (!ctx) notFound();

  const { client, schoolId } = await getDbForSchool(ctx.school.id);
  const [sessionsRes, programsRes] = await Promise.all([
    client
      .from('admission_sessions')
      .select('id, name, application_fee_kobo')
      .eq('school_id', schoolId)
      .eq('is_open', true)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(5),
    client
      .from('programs')
      .select('slug, title, class_levels')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .limit(10),
  ]);

  const programs = (programsRes.data ?? []).map((p) => ({
    slug: p.slug,
    title: p.title,
    class_levels: Array.isArray(p.class_levels) ? (p.class_levels as string[]) : [],
  }));

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 space-y-8">
      <div className="space-y-2">
        <Badge variant="gold">Online Admissions</Badge>
        <h1 className="font-serif text-4xl font-bold">Student Admissions &amp; Registration</h1>
        <p className="text-slate-600 max-w-3xl">
          Submit your application online for {ctx.school.name}
          {ctx.school.secondary_name ? ` and ${ctx.school.secondary_name}` : ''}.
        </p>
      </div>

      <AdmissionsClient
        schoolSlug={ctx.school.slug}
        schoolName={ctx.school.name}
        privacyNotice={ctx.settings.privacy_notice}
        sessions={sessionsRes.data ?? []}
        programs={programs}
      />
    </div>
  );
}
