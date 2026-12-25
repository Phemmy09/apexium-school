import { notFound } from 'next/navigation';
import { getCurrentSchool, getPublicAssetUrl } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';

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
    <div className="bg-white text-[#1D2430]">
      <section className="bg-[#132238] text-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 space-y-3">
          <h1 className="font-serif font-normal text-4xl sm:text-5xl text-white">Gallery</h1>
          <p className="text-base text-white/80">Moments from campus life at {ctx.school.name}.</p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
        {(items ?? []).length === 0 ? (
          <p className="border-t border-[#DDD7CC] pt-6 text-sm text-[#4F5A69]">
            No gallery photographs published yet.
          </p>
        ) : (
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {(items ?? []).map((item) => {
              const mediaUrl = item.external_url || getPublicAssetUrl(item.storage_path);
              return (
                <figure key={item.id} className="space-y-3">
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#F6F4EF]">
                    {mediaUrl && item.media_type === 'video' ? (
                      <video src={mediaUrl} controls className="h-full w-full object-cover" />
                    ) : mediaUrl ? (
                      <img
                        src={mediaUrl}
                        alt={item.title}
                        className="h-full w-full object-cover object-top"
                        loading="lazy"
                      />
                    ) : null}
                  </div>
                  <figcaption className="font-serif text-lg text-[#132238]">{item.title}</figcaption>
                </figure>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
