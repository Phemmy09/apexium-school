import { notFound } from 'next/navigation';
import { getCurrentSchool, getPublicAssetUrl } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export const revalidate = 60;

export default async function GalleryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await getCurrentSchool(slug);
  if (!ctx) notFound();

  const { client, schoolId } = await getDbForSchool(ctx.school.id);
  const { data: items } = await client
    .from('gallery_images')
    .select('id, title, caption, category, media_type, storage_path, external_url')
    .eq('school_id', schoolId)
    .is('deleted_at', null)
    .order('is_featured', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(60);

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 space-y-8">
      <div className="space-y-2">
        <Badge variant="gold">School Events &amp; Campus Life</Badge>
        <h1 className="font-serif text-4xl font-bold">Photo &amp; Video Gallery</h1>
        <p className="text-slate-600">Events, Career Day showcases, and campus activities at {ctx.school.name}.</p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {(items ?? []).length === 0 ? (
          <Card className="sm:col-span-3 text-sm text-slate-600">No gallery media uploaded yet.</Card>
        ) : (
          (items ?? []).map((item) => {
            const mediaUrl = item.external_url || getPublicAssetUrl(item.storage_path);
            return (
              <Card key={item.id} className="overflow-hidden p-0">
                <div className="h-56 bg-slate-900">
                  {mediaUrl && item.media_type === 'video' ? (
                    <video src={mediaUrl} controls className="h-full w-full object-cover" />
                  ) : mediaUrl ? (
                    <img src={mediaUrl} alt={item.title} className="h-full w-full object-cover" loading="lazy" />
                  ) : null}
                </div>
                <div className="p-4 space-y-1.5">
                  <Badge variant="gold">{item.category}</Badge>
                  <h3 className="font-bold text-slate-900">{item.title}</h3>
                  <p className="text-xs text-slate-600">{item.caption}</p>
                </div>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
