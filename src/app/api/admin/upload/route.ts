import path from 'node:path';
import { NextResponse, type NextRequest } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { getStaffContext } from '@/lib/auth/session';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isLocalPreviewMode } from '@/lib/tenant/local-preview';
import { getPublicAssetUrl } from '@/lib/tenant/assets';
import { writeAuditLog } from '@/lib/security/audit';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4']);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const staff = await getStaffContext();
  if (!staff || (staff.role !== 'owner' && staff.role !== 'editor')) {
    return NextResponse.json(
      { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Editor sign-in required.' } },
      { status: 403 }
    );
  }

  if (isLocalPreviewMode()) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'PREVIEW_MODE',
          message: 'File uploads require a connected Supabase Storage bucket.',
        },
      },
      { status: 400 }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_FORM', message: 'Expected multipart form data.' } },
      { status: 400 }
    );
  }

  const file = formData.get('file');
  const folderRaw = String(formData.get('folder') ?? 'gallery');
  const targetRaw = String(formData.get('target') ?? '');

  if (!(file instanceof File)) {
    return NextResponse.json(
      { ok: false, error: { code: 'MISSING_FILE', message: 'Choose a file to upload.' } },
      { status: 400 }
    );
  }

  if (folderRaw !== 'branding' && folderRaw !== 'gallery') {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_FOLDER', message: 'Invalid upload folder.' } },
      { status: 400 }
    );
  }

  const isImage = ALLOWED_IMAGE_TYPES.has(file.type);
  const isVideo = folderRaw === 'gallery' && ALLOWED_VIDEO_TYPES.has(file.type);
  if (!isImage && !isVideo) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'INVALID_TYPE',
          message: 'Only JPG, PNG, WebP images (or MP4 videos for gallery) are permitted.',
        },
      },
      { status: 400 }
    );
  }

  const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (file.size === 0 || file.size > maxBytes) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'FILE_TOO_LARGE',
          message: `File must be smaller than ${isVideo ? '25 MB' : '8 MB'}.`,
        },
      },
      { status: 400 }
    );
  }

  const ext = path.extname(file.name).toLowerCase().replace(/[^a-z0-9.]/g, '') || (isVideo ? '.mp4' : '.png');
  const baseName = path
    .basename(file.name, path.extname(file.name))
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'asset';
  const storagePath = `${staff.schoolId}/${folderRaw}/${Date.now()}-${baseName}${ext}`;

  const buffer = Buffer.from(await file.arrayBuffer());
  const admin = createSupabaseAdminClient();
  const { error: uploadErr } = await admin.storage
    .from('school-public')
    .upload(storagePath, buffer, {
      contentType: file.type,
      upsert: true,
    });

  if (uploadErr) {
    return NextResponse.json(
      { ok: false, error: { code: 'UPLOAD_FAILED', message: uploadErr.message } },
      { status: 500 }
    );
  }

  if (folderRaw === 'branding' && ['logo', 'stamp', 'signature'].includes(targetRaw)) {
    const col =
      targetRaw === 'logo'
        ? 'logo_path'
        : targetRaw === 'stamp'
          ? 'stamp_path'
          : 'principal_signature_path';
    const { error: updateErr } = await admin
      .from('school_settings')
      .update({ [col]: storagePath })
      .eq('school_id', staff.schoolId);

    if (updateErr) {
      return NextResponse.json(
        { ok: false, error: { code: 'SETTINGS_UPDATE_FAILED', message: updateErr.message } },
        { status: 500 }
      );
    }

    await writeAuditLog({
      schoolId: staff.schoolId,
      actorUserId: staff.userId,
      action: `branding.${targetRaw}_uploaded`,
      targetTable: 'school_settings',
      targetId: staff.schoolId,
    });

    revalidateTag(`school:${staff.schoolId}:settings`, 'max');
    revalidatePath(`/s/${staff.schoolSlug}`, 'layout');
    revalidatePath('/admin');
  }

  return NextResponse.json({
    ok: true,
    data: {
      storage_path: storagePath,
      public_url: getPublicAssetUrl(storagePath),
      media_type: isVideo ? 'video' : 'image',
    },
  });
}
