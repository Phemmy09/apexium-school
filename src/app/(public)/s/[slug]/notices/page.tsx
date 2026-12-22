import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';
import { formatLagosDate } from '@/lib/format';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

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
    <div className="mx-auto max-w-5xl px-4 py-14 space-y-8">
      <div className="space-y-2">
        <Badge variant="gold">Everyday School Updates</Badge>
        <h1 className="font-serif text-4xl font-bold">Daily Notice Board</h1>
        <p className="text-slate-600">Official announcements published by {ctx.school.name}.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => {
          const active = (category || 'all') === cat;
          return (
            <Link
              key={cat}
              href={cat === 'all' ? basePath : `${basePath}?category=${cat}`}
              className={`rounded-full px-4 py-1.5 text-xs font-bold uppercase ${
                active ? 'bg-slate-950 text-amber-300' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {cat}
            </Link>
          );
        })}
      </div>

      <div className="space-y-4">
        {(notices ?? []).length === 0 ? (
          <Card className="text-sm text-slate-600">No published notices for this filter yet.</Card>
        ) : (
          (notices ?? []).map((n) => (
            <Card key={n.id} className={n.pinned ? 'border-l-4 border-l-red-700' : 'border-l-4 border-l-amber-500'}>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
                <Badge variant={n.category === 'urgent' ? 'urgent' : 'gold'}>{n.category}</Badge>
                {n.pinned && <Badge variant="neutral">Pinned</Badge>}
                {n.event_date && <span>Event: {formatLagosDate(n.event_date)}</span>}
                <span>Published {formatLagosDate(n.published_at || n.created_at)}</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 mb-1.5">{n.title}</h2>
              <p className="text-sm text-slate-700 whitespace-pre-line">{n.body}</p>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
