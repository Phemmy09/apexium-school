import { createClient } from '@supabase/supabase-js';

async function main() {
  const slug = process.argv[2];
  if (!slug) {
    console.error('Usage: npm run offboard-school -- <school-slug>');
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
    .select('id, slug')
    .eq('slug', slug)
    .single();

  if (!school) {
    throw new Error(`School "${slug}" not found.`);
  }

  const schoolId = school.id as string;

  await supabase.from('schools').update({ status: 'cancelled' }).eq('id', schoolId);
  await supabase
    .from('school_members')
    .update({ deleted_at: new Date().toISOString() })
    .eq('school_id', schoolId);

  await supabase.from('audit_logs').insert({
    school_id: schoolId,
    action: 'school.offboarded',
    target_table: 'schools',
    target_id: schoolId,
  });

  console.log(`School "${slug}" marked cancelled and staff access revoked. Retain data per agreement before final purge.`);
}

main().catch((err) => {
  console.error('Offboarding failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
