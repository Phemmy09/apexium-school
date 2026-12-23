import { NextResponse, type NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { isCurrentUserSuperAdmin } from '@/lib/auth/session';
import { provisionNewSchool } from '@/lib/tenant/provision';

const onboardSchema = z.object({
  name: z.string().trim().min(3, 'Enter the school name.').max(140),
  secondary_name: z.string().trim().max(140).optional().default(''),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Slug must be at least 3 characters.')
    .max(60)
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens.'),
  motto: z.string().trim().max(160).optional().default('Excellence & Character'),
  campus_address: z.string().trim().min(4, 'Enter the campus address.').max(300),
  contact_email: z.string().trim().email('Enter a valid school email.'),
  leadership_email: z
    .string()
    .trim()
    .email('Enter a valid owner email.')
    .optional()
    .or(z.literal('')),
  phone_primary: z.string().trim().min(6, 'Enter a school phone number.').max(40),
  whatsapp_number: z.string().trim().max(40).optional().default(''),
  preset: z.enum(['unified', 'primary', 'secondary']).default('unified'),
  owner_name: z.string().trim().max(120).optional().default(''),
  owner_password: z.string().max(128).optional().default(''),
});

export async function POST(req: NextRequest) {
  const superAdmin = await isCurrentUserSuperAdmin();
  if (!superAdmin) {
    return NextResponse.json(
      { ok: false, error: { code: 'FORBIDDEN', message: 'Super Admin access required.' } },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON.' } },
      { status: 400 }
    );
  }

  const parsed = onboardSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'VALIDATION',
          message: parsed.error.issues[0]?.message || 'Check school fields.',
        },
      },
      { status: 400 }
    );
  }

  const result = await provisionNewSchool({
    ...parsed.data,
    leadership_email: parsed.data.leadership_email || '',
    actorUserId: superAdmin.userId,
    source: 'super_admin_wizard',
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: { code: result.code, message: result.message } },
      { status: result.status }
    );
  }

  revalidatePath('/super-admin');
  revalidatePath('/');
  return NextResponse.json(
    {
      ok: true,
      data: {
        schoolId: result.schoolId,
        slug: result.slug,
        ownerStatus: result.ownerStatus,
        websiteUrl: result.websiteUrl,
        portalUrl: result.portalUrl,
        adminUrl: result.adminUrl,
      },
    },
    { status: 201 }
  );
}
