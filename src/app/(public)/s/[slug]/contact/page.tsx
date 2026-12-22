import { notFound } from 'next/navigation';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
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
    <div className="mx-auto max-w-6xl px-4 py-14 space-y-8">
      <div className="space-y-2">
        <Badge variant="gold">Contact &amp; Campus</Badge>
        <h1 className="font-serif text-4xl font-bold">Contact {school.name}</h1>
      </div>

      <div className="grid gap-8 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7">
          <ContactClient schoolSlug={school.slug} />
        </div>
        <div className="lg:col-span-5 space-y-5">
          <Card className="space-y-3 text-sm">
            <h2 className="font-serif text-2xl font-bold">School Office Details</h2>
            {settings.campus_address && (
              <p>
                <strong>Address:</strong> {settings.campus_address}
              </p>
            )}
            {settings.phone_primary && (
              <p>
                <strong>Phone:</strong> {settings.phone_primary}
              </p>
            )}
            {settings.contact_email && (
              <p>
                <strong>School Email:</strong>{' '}
                <a href={`mailto:${settings.contact_email}`} className="font-semibold underline">
                  {settings.contact_email}
                </a>
              </p>
            )}
            {settings.leadership_email && (
              <p>
                <strong>Proprietress Email:</strong>{' '}
                <a href={`mailto:${settings.leadership_email}`} className="font-semibold underline">
                  {settings.leadership_email}
                </a>
              </p>
            )}
            {socials.length > 0 && (
              <div className="pt-2 flex flex-wrap gap-2">
                {socials.map(([name, url]) => (
                  <a
                    key={name}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold capitalize"
                  >
                    {name} ↗
                  </a>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
