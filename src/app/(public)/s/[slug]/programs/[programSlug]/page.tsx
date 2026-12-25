import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';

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
    <div className="bg-white text-[#1D2430]">
      <section className="bg-[#132238] text-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 space-y-3">
          {program.age_or_grade_range && (
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#E6D6B8]">
              {program.age_or_grade_range}
            </p>
          )}
          <h1 className="font-serif font-normal text-4xl sm:text-5xl text-white">
            {program.title}
          </h1>
          <p className="text-base text-white/80 max-w-2xl leading-relaxed">{program.summary}</p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-16 sm:py-20 grid gap-14 md:grid-cols-12">
        <div className="md:col-span-7 space-y-6">
          <div className="h-px w-10 bg-[#9E2A4B]" />
          <h2 className="font-serif font-normal text-3xl text-[#132238]">
            Curriculum &amp; Academic Focus
          </h2>
          <ul className="divide-y divide-[#DDD7CC] border-y border-[#DDD7CC]">
            {highlights.map((item) => (
              <li key={item} className="py-4 text-sm text-[#4F5A69] flex items-baseline gap-4">
                <span className="text-[#9E2A4B] font-serif">&mdash;</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="md:col-span-5 space-y-8 bg-[#F6F4EF] p-8 border border-[#DDD7CC] self-start">
          <div className="space-y-3">
            <h2 className="font-serif font-normal text-2xl text-[#132238]">Year Groups</h2>
            <p className="text-sm text-[#4F5A69] leading-relaxed">
              {levels.join('  ·  ')}
            </p>
          </div>
          {ctx.settings.same_campus_note && (
            <p className="text-xs text-[#4F5A69] leading-relaxed border-t border-[#DDD7CC] pt-5">
              {ctx.settings.same_campus_note}
            </p>
          )}
          <div className="flex flex-col gap-3 pt-2">
            <Link
              href={`${basePath}/admissions`}
              className="bg-[#132238] px-6 py-3.5 text-center text-[11px] uppercase tracking-[0.18em] font-semibold text-white hover:bg-[#1E3354] transition-colors"
            >
              Apply for Admission
            </Link>
            <Link
              href={`${basePath}/portal#fees`}
              className="border border-[#132238] px-6 py-3.5 text-center text-[11px] uppercase tracking-[0.18em] font-semibold text-[#132238] hover:bg-[#132238] hover:text-white transition-colors"
            >
              View Fee Schedule
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
