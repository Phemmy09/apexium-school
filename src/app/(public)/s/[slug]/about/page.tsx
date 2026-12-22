import { notFound } from 'next/navigation';
import { getCurrentSchool, getPublicAssetUrl } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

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
    <div className="mx-auto max-w-6xl px-4 py-14 space-y-12">
      <div className="space-y-3">
        <Badge variant="gold">Complete School Profile</Badge>
        <h1 className="font-serif text-4xl font-bold">
          About {school.name} {school.secondary_name ? `& ${school.secondary_name}` : ''}
        </h1>
        {settings.motto && <p className="font-serif text-xl italic text-amber-800">{settings.motto}</p>}
        <p className="text-slate-600 max-w-3xl">{settings.same_campus_note || settings.campus_address}</p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <Badge variant="gold">Vision</Badge>
          <h2 className="font-serif text-2xl font-bold mt-3 mb-2">Our Vision</h2>
          <p className="text-slate-600">{settings.vision}</p>
        </Card>
        <Card>
          <Badge variant="gold">Mission</Badge>
          <h2 className="font-serif text-2xl font-bold mt-3 mb-2">Our Mission</h2>
          <p className="text-slate-600">{settings.mission}</p>
        </Card>
      </div>

      <div className="space-y-6">
        <h2 className="font-serif text-3xl font-bold">School Leadership</h2>
        <div className="grid gap-6 md:grid-cols-2">
          {(leaders ?? []).map((leader) => {
            const photoUrl = getPublicAssetUrl(leader.photo_path);
            return (
              <Card key={leader.id} className="flex flex-col sm:flex-row gap-5 items-start">
                {photoUrl && (
                  <img
                    src={photoUrl}
                    alt={leader.full_name}
                    className="w-28 h-36 rounded-xl object-cover object-top shrink-0 border-2 border-amber-500"
                  />
                )}
                <div className="space-y-2">
                  <h3 className="text-lg font-bold">{leader.full_name}</h3>
                  <p className="text-xs font-bold uppercase tracking-wide text-amber-800">{leader.title}</p>
                  <p className="text-sm text-slate-600">{leader.bio}</p>
                  {leader.email && (
                    <p className="text-xs text-slate-700">
                      Email:{' '}
                      <a href={`mailto:${leader.email}`} className="font-semibold underline">
                        {leader.email}
                      </a>
                    </p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      <Card className="bg-slate-50">
        <h3 className="font-bold text-slate-900 mb-1">Data Protection &amp; Privacy Notice (NDPA)</h3>
        <p className="text-sm text-slate-600">{settings.privacy_notice}</p>
      </Card>
    </div>
  );
}
