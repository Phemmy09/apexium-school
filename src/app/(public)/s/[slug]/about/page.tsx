import { notFound } from 'next/navigation';
import { getCurrentSchool, getPublicAssetUrl } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';

export const revalidate = 60;

export default async function SchoolAboutPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await getCurrentSchool(slug);
  if (!ctx) notFound();

  const { school, settings } = ctx;
  const { client, schoolId } = await getDbForSchool(school.id);
  const { data: leaders } = await client
    .from('leadership_profiles')
    .select('id, full_name, title, bio, photo_path, email')
    .eq('school_id', schoolId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .limit(20);

  return (
    <div className="bg-white text-[#1D2430]">
      <section className="bg-[#132238] text-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 space-y-3">
          <h1 className="font-serif font-normal text-4xl sm:text-5xl text-white">
            About {school.name}
          </h1>
          {settings.motto && (
            <p className="font-serif italic text-xl text-[#E6D6B8]">{settings.motto}</p>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-16 sm:py-20 space-y-20">
        {(settings.same_campus_note || settings.campus_address) && (
          <p className="font-serif text-2xl sm:text-3xl leading-relaxed text-[#132238] max-w-3xl">
            {settings.same_campus_note || settings.campus_address}
          </p>
        )}

        <div className="grid gap-12 md:grid-cols-2 border-t border-[#DDD7CC] pt-12">
          <div className="space-y-3">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#9E2A4B]">Vision</p>
            <h2 className="font-serif font-normal text-3xl text-[#132238]">Our Vision</h2>
            <p className="text-sm text-[#4F5A69] leading-[1.8]">{settings.vision}</p>
          </div>
          <div className="space-y-3">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#9E2A4B]">Mission</p>
            <h2 className="font-serif font-normal text-3xl text-[#132238]">Our Mission</h2>
            <p className="text-sm text-[#4F5A69] leading-[1.8]">{settings.mission}</p>
          </div>
        </div>

        {(leaders ?? []).length > 0 && (
          <div className="space-y-10 border-t border-[#DDD7CC] pt-12">
            <h2 className="font-serif font-normal text-3xl sm:text-4xl text-[#132238]">
              Leadership
            </h2>
            <div className="grid gap-12 md:grid-cols-2">
              {(leaders ?? []).map((leader) => {
                const photoUrl = getPublicAssetUrl(leader.photo_path);
                return (
                  <article key={leader.id} className="flex flex-col sm:flex-row gap-6 items-start">
                    {photoUrl && (
                      <div className="bg-[#F6F4EF] p-2 shrink-0 w-36">
                        <img
                          src={photoUrl}
                          alt={leader.full_name}
                          className="w-full aspect-[4/5] object-cover object-top"
                        />
                      </div>
                    )}
                    <div className="space-y-2">
                      <h3 className="font-serif text-2xl text-[#132238]">{leader.full_name}</h3>
                      <p className="text-[10px] uppercase tracking-[0.18em] text-[#9E2A4B]">
                        {leader.title}
                      </p>
                      <p className="text-sm text-[#4F5A69] leading-relaxed">{leader.bio}</p>
                      {leader.email && (
                        <p className="text-xs text-[#4F5A69] pt-1">
                          <a
                            href={`mailto:${leader.email}`}
                            className="underline underline-offset-4 hover:text-[#132238]"
                          >
                            {leader.email}
                          </a>
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        <div className="border-t border-[#DDD7CC] pt-8 max-w-3xl">
          <h3 className="text-[11px] uppercase tracking-[0.18em] text-[#7A8390] mb-2">
            Data Protection &amp; Privacy
          </h3>
          <p className="text-xs text-[#4F5A69] leading-relaxed">{settings.privacy_notice}</p>
        </div>
      </div>
    </div>
  );
}
