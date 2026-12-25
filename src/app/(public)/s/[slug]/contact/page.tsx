import { notFound } from 'next/navigation';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { ContactClient } from '@/components/school/ContactClient';

export const revalidate = 60;

export default async function ContactPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await getCurrentSchool(slug);
  if (!ctx) notFound();

  const { school, settings } = ctx;
  const socials = Object.entries(settings.social_links ?? {}).filter(
    (entry): entry is [string, string] =>
      typeof entry[1] === 'string' && entry[1].trim().length > 0
  );

  return (
    <div className="bg-[#F6F4EF] text-[#1D2430]">
      <section className="bg-[#132238] text-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 space-y-3">
          <h1 className="font-serif font-normal text-4xl sm:text-5xl text-white">Contact</h1>
          <p className="text-base text-white/80">Enquiries and correspondence for {school.name}.</p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-14 sm:py-16 grid gap-10 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7">
          <ContactClient schoolSlug={school.slug} />
        </div>
        <div className="lg:col-span-5 bg-white border border-[#DDD7CC] p-8 space-y-5">
          <h2 className="font-serif font-normal text-2xl text-[#132238]">School Office</h2>
          <dl className="space-y-4 text-sm text-[#4F5A69] border-t border-[#DDD7CC] pt-5">
            {settings.campus_address && (
              <div>
                <dt className="text-[10px] uppercase tracking-[0.18em] text-[#7A8390] mb-1">
                  Address
                </dt>
                <dd>{settings.campus_address}</dd>
              </div>
            )}
            {settings.phone_primary && (
              <div>
                <dt className="text-[10px] uppercase tracking-[0.18em] text-[#7A8390] mb-1">
                  Telephone
                </dt>
                <dd>{settings.phone_primary}</dd>
              </div>
            )}
            {settings.contact_email && (
              <div>
                <dt className="text-[10px] uppercase tracking-[0.18em] text-[#7A8390] mb-1">
                  General Enquiries
                </dt>
                <dd>
                  <a href={`mailto:${settings.contact_email}`} className="underline underline-offset-4 hover:text-[#132238]">
                    {settings.contact_email}
                  </a>
                </dd>
              </div>
            )}
            {settings.leadership_email && settings.leadership_email !== settings.contact_email && (
              <div>
                <dt className="text-[10px] uppercase tracking-[0.18em] text-[#7A8390] mb-1">
                  Proprietress
                </dt>
                <dd>
                  <a href={`mailto:${settings.leadership_email}`} className="underline underline-offset-4 hover:text-[#132238]">
                    {settings.leadership_email}
                  </a>
                </dd>
              </div>
            )}
          </dl>
          {socials.length > 0 && (
            <div className="pt-4 border-t border-[#DDD7CC] flex flex-wrap gap-4 text-[11px] uppercase tracking-[0.14em]">
              {socials.map(([name, url]) => (
                <a
                  key={name}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#132238] border-b border-[#132238]/50 pb-0.5 capitalize"
                >
                  {name}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
