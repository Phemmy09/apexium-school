import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export const revalidate = 60;

export default async function ProgramDetailPage({
  params,
}: {
  params: Promise<{ slug: string; programSlug: string }>;
}) {
  const { slug, programSlug } = await params;
  const ctx = await getCurrentSchool(slug);
  if (!ctx) notFound();

  const { client, schoolId } = await getDbForSchool(ctx.school.id);
  const { data: program } = await client
    .from('programs')
    .select('id, slug, title, age_or_grade_range, summary, curriculum_highlights, class_levels')
    .eq('school_id', schoolId)
    .eq('slug', programSlug)
    .is('deleted_at', null)
    .maybeSingle();

  if (!program) notFound();

  const basePath = `/s/${ctx.school.slug}`;
  const highlights = (program.curriculum_highlights as string[]) ?? [];
  const levels = (program.class_levels as string[]) ?? [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 space-y-8">
      <div className="space-y-3">
        <Badge variant="gold">{program.age_or_grade_range || 'Academic Division'}</Badge>
        <h1 className="font-serif text-4xl font-bold">{program.title}</h1>
        <p className="text-slate-600 max-w-3xl text-lg">{program.summary}</p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <h2 className="font-serif text-2xl font-bold mb-4">Curriculum &amp; Learning Highlights</h2>
          <ul className="space-y-2.5 text-sm text-slate-700">
            {highlights.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="font-bold text-amber-700">✓</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="flex flex-col justify-between space-y-5">
          <div>
            <h2 className="font-serif text-2xl font-bold mb-3">Classes Offered</h2>
            <div className="flex flex-wrap gap-2">
              {levels.map((lvl) => (
                <Badge key={lvl} variant="emerald">{lvl}</Badge>
              ))}
            </div>
            {ctx.settings.same_campus_note && (
              <p className="text-sm text-slate-600 mt-4">{ctx.settings.same_campus_note}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`${basePath}/admissions`}
              className="rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950"
            >
              Apply for {program.title}
            </Link>
            <Link
              href={`${basePath}/portal#fees`}
              className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold"
            >
              View Fee Schedule
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
