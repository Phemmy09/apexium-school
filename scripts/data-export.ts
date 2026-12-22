import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

async function main() {
  const slug = process.argv[2];
  if (!slug) {
    console.error('Usage: npm run data-export -- <school-slug>');
    process.exit(1);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: school } = await supabase
    .from('schools')
    .select('id, name, slug, status')
    .eq('slug', slug)
    .single();

  if (!school) {
    throw new Error(`School "${slug}" not found.`);
  }

  const schoolId = school.id as string;
  const [settings, notices, applications, payments] = await Promise.all([
    supabase.from('school_settings').select('*').eq('school_id', schoolId),
    supabase.from('notices').select('*').eq('school_id', schoolId),
    supabase.from('admission_applications').select('*').eq('school_id', schoolId),
    supabase.from('payments').select('*').eq('school_id', schoolId),
  ]);

  const outDir = path.resolve(process.cwd(), 'exports');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `${slug}-${Date.now()}.json`);
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        exported_at: new Date().toISOString(),
        school,
        settings: settings.data ?? [],
        notices: notices.data ?? [],
        admission_applications: applications.data ?? [],
        payments: payments.data ?? [],
      },
      null,
      2
    )
  );

  await supabase.from('audit_logs').insert({
    school_id: schoolId,
    action: 'school.data_exported',
    target_table: 'schools',
    target_id: schoolId,
  });

  console.log(`Exported tenant bundle for ${slug} to ${outPath}`);
}

main().catch((err) => {
  console.error('Export failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
