import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';
import { formatLagosDate } from '@/lib/format';

export const revalidate = 60;

export default async function NoticesPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ category?: string }>;
}) {
  const { slug } = await params;
  const { category } = await searchParams;
  const ctx = await getCurrentSchool(slug);
  if (!ctx) notFound();

  const { client, schoolId } = await getDbForSchool(ctx.school.id);
  let query = client
    .from('notices')
    .select('id, title, body, category, pinned, event_date, published_at, created_at')
    .eq('school_id', schoolId)
    .eq('status', 'published')
    .is('deleted_at', null)
    .order('pinned', { ascending: false })
    .order('published_at', { ascending: false })
    .limit(50);

  if (category && category !== 'all') {
    query = query.eq('category', category);
  }

  const { data: notices } = await query;
  const basePath = `/s/${ctx.school.slug}/notices`;
  const categories = ['all', 'urgent', 'general', 'montessori', 'primary', 'college'];

  return (
    <div className="bg-white text-[#1D2430]">
      <section className="bg-[#132238] text-white py-16 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 space-y-3">
          <h1 className="font-serif font-normal text-4xl sm:text-5xl text-white">
            News &amp; Notices
          </h1>
          <p className="text-base text-white/80">
            Official announcements from {ctx.school.name}.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-14 sm:py-16 space-y-10">
        <div className="flex flex-wrap gap-6 border-b border-[#DDD7CC] pb-3 text-[11px] uppercase tracking-[0.16em]">
          {categories.map((cat) => {
            const active = (category || 'all') === cat;
            return (
              <Link
                key={cat}
                href={cat === 'all' ? basePath : `${basePath}?category=${cat}`}
                className={
                  active
                    ? 'text-[#132238] font-semibold border-b-2 border-[#9E2A4B] pb-3 -mb-[13px]'
                    : 'text-[#7A8390] hover:text-[#132238] pb-3 -mb-[13px]'
                }
              >
                {cat}
              </Link>
            );
          })}
        </div>

        <div className="divide-y divide-[#DDD7CC]">
          {(notices ?? []).length === 0 ? (
            <p className="py-6 text-sm text-[#4F5A69]">
              No published notices for this selection.
            </p>
          ) : (
            (notices ?? []).map((n) => (
              <article key={n.id} className="py-8 space-y-2.5">
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#7A8390]">
                  {formatLagosDate(n.published_at || n.created_at)}
                  {n.category ? `  ·  ${n.category}` : ''}
                  {n.event_date ? `  ·  Event: ${formatLagosDate(n.event_date)}` : ''}
                </p>
                <h2 className="font-serif font-normal text-2xl sm:text-3xl text-[#132238]">
                  {n.title}
                </h2>
                <p className="text-sm text-[#4F5A69] leading-[1.8] whitespace-pre-line max-w-3xl">
                  {n.body}
                </p>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
