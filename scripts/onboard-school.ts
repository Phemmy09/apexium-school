import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { onboardSchoolSchema } from '../src/lib/validation/schemas';

async function uploadLocalAsset(
  supabase: SupabaseClient,
  schoolId: string,
  localRelPath: string,
  folder: string
): Promise<string | null> {
  const abs = path.resolve(process.cwd(), localRelPath);
  if (!fs.existsSync(abs)) {
    console.warn(`Asset not found, skipping: ${localRelPath}`);
    return null;
  }
  const bytes = fs.readFileSync(abs);
  const ext = path.extname(abs).toLowerCase();
  const contentType = ext === '.png' ? 'image/png' : 'image/jpeg';
  const storagePath = `${schoolId}/${folder}/${path.basename(abs)}`;

  const { error } = await supabase.storage
    .from('school-public')
    .upload(storagePath, bytes, { contentType, upsert: true });

  if (error) {
    throw new Error(`Failed uploading ${localRelPath}: ${error.message}`);
  }
  return storagePath;
}

async function main() {
  // Load .env then .env.local automatically when invoked via `npm run onboard-school`
  for (const envName of ['.env', '.env.local']) {
    const envPath = path.resolve(process.cwd(), envName);
    if (!fs.existsSync(envPath)) continue;
    for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
      if (key) {
        process.env[key] = val;
      }
    }
  }

  const jsonArg = process.argv[2];
  if (!jsonArg) {
    console.error('Usage: npm run onboard-school -- ./schools/<slug>.json');
    process.exit(1);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.');
    process.exit(1);
  }

  const rawJson = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), jsonArg), 'utf8')) as unknown;
  const parsed = onboardSchoolSchema.parse(rawJson);

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 1. Check slug uniqueness
  const { data: existing } = await supabase
    .from('schools')
    .select('id')
    .eq('slug', parsed.slug)
    .maybeSingle();

  if (existing) {
    throw new Error(`School with slug "${parsed.slug}" already exists (${existing.id}).`);
  }

  // 2. Insert school
  const { data: school, error: schoolErr } = await supabase
    .from('schools')
    .insert({
      name: parsed.name,
      secondary_name: parsed.secondary_name ?? null,
      slug: parsed.slug,
      status: parsed.status,
      timezone: 'Africa/Lagos',
    })
    .select('id, slug, name')
    .single();

  if (schoolErr || !school) {
    throw new Error(`Failed inserting school: ${schoolErr?.message}`);
  }

  const schoolId = school.id as string;

  // 3. Upload logo & insert school_settings
  const logoPath = parsed.logo_asset_file
    ? await uploadLocalAsset(supabase, schoolId, parsed.logo_asset_file, 'branding')
    : null;

  const { error: settingsErr } = await supabase.from('school_settings').insert({
    school_id: schoolId,
    logo_path: logoPath,
    colors: parsed.colors ?? undefined,
    tagline: parsed.tagline,
    motto: parsed.motto,
    vision: parsed.vision,
    mission: parsed.mission,
    campus_address: parsed.campus_address,
    same_campus_note: parsed.same_campus_note,
    contact_email: parsed.contact_email,
    leadership_email: parsed.leadership_email,
    phone_primary: parsed.phone_primary,
    whatsapp_number: parsed.whatsapp_number,
    social_links: parsed.social_links,
    school_code: parsed.school_code,
    paystack_subaccount_code: parsed.paystack_subaccount_code,
    bank_payment_instructions: parsed.bank_payment_instructions,
  });
  if (settingsErr) throw new Error(`school_settings insert failed: ${settingsErr.message}`);

  // 4. Optional custom domain
  if (parsed.domain) {
    await supabase.from('school_domains').insert({
      school_id: schoolId,
      domain: parsed.domain,
      is_primary: true,
    });
  }

  // 5. Invite owner user & assign school_members role='owner'
  const { data: invited, error: inviteErr } = await supabase.auth.admin.inviteUserByEmail(
    parsed.owner_email
  );
  if (inviteErr || !invited.user) {
    console.warn(`Note: Could not send invite automatically (${inviteErr?.message}). Link owner manually.`);
  } else {
    await supabase.from('school_members').insert({
      school_id: schoolId,
      user_id: invited.user.id,
      role: 'owner',
    });
  }

  // 6. Seed leadership profiles
  for (let i = 0; i < parsed.leadership.length; i += 1) {
    const l = parsed.leadership[i]!;
    const photoPath = l.photo_asset_file
      ? await uploadLocalAsset(supabase, schoolId, l.photo_asset_file, 'leadership')
      : null;
    await supabase.from('leadership_profiles').insert({
      school_id: schoolId,
      full_name: l.full_name,
      title: l.title,
      bio: l.bio,
      email: l.email,
      photo_path: photoPath,
      sort_order: i + 1,
    });
  }

  // 7. Seed programs
  for (let i = 0; i < parsed.programs.length; i += 1) {
    const p = parsed.programs[i]!;
    await supabase.from('programs').insert({
      school_id: schoolId,
      slug: p.slug,
      title: p.title,
      age_or_grade_range: p.age_or_grade_range,
      summary: p.summary,
      curriculum_highlights: p.curriculum_highlights,
      class_levels: p.class_levels,
      sort_order: i + 1,
    });
  }

  // 8. Seed admission session
  if (parsed.admission_session) {
    await supabase.from('admission_sessions').insert({
      school_id: schoolId,
      name: parsed.admission_session.name,
      starts_on: parsed.admission_session.starts_on,
      is_open: parsed.admission_session.is_open,
      application_fee_kobo: parsed.admission_session.application_fee_kobo,
    });
  }

  // 9. Seed fee items
  for (let i = 0; i < parsed.fee_items.length; i += 1) {
    const f = parsed.fee_items[i]!;
    await supabase.from('fee_items').insert({
      school_id: schoolId,
      section: f.section,
      class_group: f.class_group,
      title: f.title,
      amount_kobo: f.amount_kobo,
      levy_kobo: f.levy_kobo,
      notes: f.notes,
      sort_order: i + 1,
    });
  }

  // 10. Seed gallery
  for (const g of parsed.gallery) {
    const storagePath = g.asset_file
      ? await uploadLocalAsset(supabase, schoolId, g.asset_file, 'gallery')
      : null;
    await supabase.from('gallery_images').insert({
      school_id: schoolId,
      title: g.title,
      caption: g.caption,
      category: g.category,
      media_type: g.media_type,
      storage_path: storagePath,
      external_url: g.external_url ?? null,
      is_featured: g.is_featured,
    });
  }

  // 11. Seed notices
  for (const n of parsed.notices) {
    await supabase.from('notices').insert({
      school_id: schoolId,
      title: n.title,
      body: n.body,
      category: n.category,
      status: 'published',
      pinned: n.pinned,
      event_date: n.event_date ?? null,
      published_at: new Date().toISOString(),
    });
  }

  // 12. Seed starter academic session, term, classes, subjects, auto-comments & QR classroom
  const { data: sessionRow } = await supabase
    .from('academic_sessions')
    .insert({
      school_id: schoolId,
      name: parsed.admission_session?.name ?? '2027/2028 Academic Session',
      starts_on: parsed.admission_session?.starts_on ?? '2027-09-01',
      ends_on: '2028-07-31',
      is_current: true,
    })
    .select('id')
    .single();

  if (sessionRow) {
    await supabase.from('terms').insert({
      school_id: schoolId,
      session_id: sessionRow.id,
      name: 'First Term',
      starts_on: parsed.admission_session?.starts_on ?? '2027-09-01',
      ends_on: '2027-12-15',
      next_term_begins_on: '2028-01-10',
      is_current: true,
    });
  }

  let sortOrder = 1;
  for (const prog of parsed.programs) {
    for (const lvl of prog.class_levels) {
      await supabase.from('school_classes').insert({
        school_id: schoolId,
        name: lvl,
        section: prog.title,
        sort_order: sortOrder++,
      });
    }
  }

  const defaultSubjects = [
    { name: 'English Language', code: 'ENG' },
    { name: 'Mathematics', code: 'MTH' },
    { name: 'Basic Science & Technology', code: 'BST' },
    { name: 'Phonics & Diction', code: 'PHN' },
    { name: 'Civic & Moral Education', code: 'CVE' },
  ];
  for (const subj of defaultSubjects) {
    await supabase.from('subjects').insert({ school_id: schoolId, name: subj.name, code: subj.code });
  }

  await supabase.from('result_auto_comments').insert([
    {
      school_id: schoolId,
      min_score: 0,
      max_score: 39,
      next_term_bill_note: 'Please settle outstanding term balance at the Bursary.',
      class_teacher_comment: 'Needs closer revision and extra guided support.',
      principal_comment: 'Fair attempt. Encourage daily reading practice at home.',
    },
    {
      school_id: schoolId,
      min_score: 40,
      max_score: 69,
      next_term_bill_note: 'Next term fees schedule attached on the Bursary Portal.',
      class_teacher_comment: 'Good effort; can achieve even higher with consistency.',
      principal_comment: 'A commendable term performance.',
    },
    {
      school_id: schoolId,
      min_score: 70,
      max_score: 100,
      next_term_bill_note: 'Next term fees schedule attached on the Bursary Portal.',
      class_teacher_comment: 'Outstanding academic performance and conduct!',
      principal_comment: 'Excellent work — keep striving for excellence.',
    },
  ]);

  // 13. Audit log
  await supabase.from('audit_logs').insert({
    school_id: schoolId,
    action: 'school.onboarded',
    target_table: 'schools',
    target_id: schoolId,
  });

  console.log('\nSchool onboarded successfully!');
  console.log(`School ID: ${schoolId}`);
  console.log(`Public URL: /s/${parsed.slug}`);
  if (parsed.domain) {
    console.log(`Custom Domain: Point CNAME/A record for ${parsed.domain} to Vercel and verify in Super Admin.`);
  }
  console.log('Next: Complete docs/onboarding-checklist.md');
}

main().catch((err) => {
  console.error('Onboarding failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
