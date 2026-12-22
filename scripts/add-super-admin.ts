import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

async function main() {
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
      if (key) process.env[key] = val;
    }
  }

  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    console.error('Usage: npm run add-super-admin -- <email>');
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.');
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: list, error: listErr } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (listErr) throw new Error(listErr.message);

  let user = list.users.find((u) => (u.email || '').toLowerCase() === email);
  if (!user) {
    const { data: invited, error: invErr } = await supabase.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'}/super-admin`,
    });
    if (invErr || !invited.user) {
      throw new Error(`Failed to invite ${email}: ${invErr?.message}`);
    }
    user = invited.user;
    console.log(`Invited user: ${user.email} (${user.id})`);
  }

  const { error: upsertErr } = await supabase
    .from('platform_admins')
    .upsert({ user_id: user.id }, { onConflict: 'user_id' });
  if (upsertErr) throw new Error(`Failed adding to platform_admins: ${upsertErr.message}`);

  console.log(`Registered ${user.email} (${user.id}) as platform super admin across all schools.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
