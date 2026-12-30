import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';
import { getStaffContext } from '@/lib/auth/session';
import { getPublicAssetUrl } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';
import { isLocalPreviewMode } from '@/lib/tenant/local-preview';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { writeAuditLog } from '@/lib/security/audit';
import { getStudentPortalSession } from '@/lib/students/session';
import {
  normalizeDocumentCategory,
  parseStudentDocuments,
  validatePassportPhotoBuffer,
  validateStudentDocumentBuffer,
} from '@/lib/students/standards';
import type { StudentDocumentItem } from '@/lib/ledger/types';

async function resolveActor(
  req: NextRequest,
  requestedStudentId?: string | null
): Promise<
  | {
      ok: true;
      actorType: 'staff' | 'student';
      actorUserId: string | null;
      schoolId: string;
      schoolSlug: string;
      studentId: string;
    }
  | { ok: false; status: number; message: string }
> {
  const studentSession = getStudentPortalSession(req);
  if (
    studentSession &&
    (!requestedStudentId || requestedStudentId === studentSession.studentId)
  ) {
    return {
      ok: true,
      actorType: 'student',
      actorUserId: null,
      schoolId: studentSession.schoolId,
      schoolSlug: studentSession.schoolSlug,
      studentId: studentSession.studentId,
    };
  }

  const staff = await getStaffContext();
  if (staff && ['owner', 'editor', 'bursar'].includes(staff.role)) {
    if (!requestedStudentId) {
      return { ok: false, status: 400, message: 'student_id is required for staff uploads.' };
    }
    return {
      ok: true,
      actorType: 'staff',
      actorUserId: staff.userId,
      schoolId: staff.schoolId,
      schoolSlug: staff.schoolSlug,
      studentId: requestedStudentId,
    };
  }

  return {
    ok: false,
    status: 401,
    message: 'Sign in to your Student Portal or Staff Admin Dashboard to manage files.',
  };
}

async function signDocs(
  client: Awaited<ReturnType<typeof getDbForSchool>>['client'],
  schoolId: string,
  docs: StudentDocumentItem[]
): Promise<StudentDocumentItem[]> {
  if (isLocalPreviewMode() || docs.length === 0) return docs;
  return Promise.all(
    docs.map(async (doc) => {
      if (!doc.storage_path.startsWith(`${schoolId}/`)) {
        return { ...doc, signed_url: null };
      }
      try {
        const { data } = await client.storage
          .from('school-private')
          .createSignedUrl(doc.storage_path, 3600);
        return { ...doc, signed_url: data?.signedUrl ?? null };
      } catch {
        return { ...doc, signed_url: null };
      }
    })
  );
}

export async function GET(req: NextRequest) {
  const studentId = req.nextUrl.searchParams.get('student_id');
  const documentId = req.nextUrl.searchParams.get('document_id');
  if (!studentId || !documentId) {
    return NextResponse.json(
      { ok: false, error: { code: 'VALIDATION', message: 'student_id and document_id are required.' } },
      { status: 400 }
    );
  }

  const actor = await resolveActor(req, studentId);
  if (!actor.ok) {
    return NextResponse.json(
      { ok: false, error: { code: 'UNAUTHORIZED', message: actor.message } },
      { status: actor.status }
    );
  }

  const { client, schoolId } = await getDbForSchool(actor.schoolId);
  const { data: student } = await client
    .from('students')
    .select('documents')
    .eq('id', actor.studentId)
    .eq('school_id', schoolId)
    .is('deleted_at', null)
    .maybeSingle();

  const docs = parseStudentDocuments(student?.documents);
  const doc = docs.find((d) => d.id === documentId);
  if (!doc || !doc.storage_path.startsWith(`${schoolId}/`)) {
    return NextResponse.json(
      { ok: false, error: { code: 'NOT_FOUND', message: 'Document not found.' } },
      { status: 404 }
    );
  }

  if (isLocalPreviewMode()) {
    return NextResponse.json({
      ok: true,
      data: { signed_url: null, local_preview: true, label: doc.label },
    });
  }

  const { data, error } = await client.storage
    .from('school-private')
    .createSignedUrl(doc.storage_path, 3600);

  if (error || !data?.signedUrl) {
    return NextResponse.json(
      { ok: false, error: { code: 'SIGN_ERROR', message: 'Could not generate document link.' } },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, data: { signed_url: data.signedUrl, label: doc.label } });
}

export async function POST(req: NextRequest) {
  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_FORM', message: 'Expected multipart form upload.' } },
      { status: 400 }
    );
  }

  const requestedStudentId = String(fd.get('student_id') ?? '').trim() || null;
  const actor = await resolveActor(req, requestedStudentId);
  if (!actor.ok) {
    return NextResponse.json(
      { ok: false, error: { code: 'UNAUTHORIZED', message: actor.message } },
      { status: actor.status }
    );
  }

  const kind = String(fd.get('kind') ?? 'photo') === 'document' ? 'document' : 'photo';
  const file = fd.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json(
      { ok: false, error: { code: 'MISSING_FILE', message: 'Please attach a file.' } },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const bytes = new Uint8Array(buffer);
  const { client, schoolId } = await getDbForSchool(actor.schoolId);

  const { data: student } = await client
    .from('students')
    .select('id, documents, photo_path')
    .eq('id', actor.studentId)
    .eq('school_id', schoolId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!student) {
    return NextResponse.json(
      { ok: false, error: { code: 'NOT_FOUND', message: 'Student record not found.' } },
      { status: 404 }
    );
  }

  if (kind === 'photo') {
    const check = validatePassportPhotoBuffer(bytes, file.size);
    if (!check.ok) {
      return NextResponse.json(
        { ok: false, error: { code: check.code, message: check.message } },
        { status: check.status }
      );
    }

    const storagePath = `${schoolId}/students/${actor.studentId}/passport-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${check.ext}`;

    if (isLocalPreviewMode()) {
      const dataUrl = `data:${check.mime};base64,${buffer.toString('base64')}`;
      await client
        .from('students')
        .update({ photo_path: dataUrl, updated_at: new Date().toISOString() })
        .eq('id', actor.studentId)
        .eq('school_id', schoolId);
      return NextResponse.json({
        ok: true,
        data: { photo_path: dataUrl, photo_url: dataUrl },
      });
    }

    const { error: uploadError } = await client.storage
      .from('school-public')
      .upload(storagePath, buffer, {
        contentType: check.mime,
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        { ok: false, error: { code: 'UPLOAD_FAILED', message: 'Could not upload passport photo.' } },
        { status: 500 }
      );
    }

    await client
      .from('students')
      .update({ photo_path: storagePath, updated_at: new Date().toISOString() })
      .eq('id', actor.studentId)
      .eq('school_id', schoolId);

    await writeAuditLog({
      schoolId,
      actorUserId: actor.actorUserId,
      action:
        actor.actorType === 'student'
          ? 'student.photo_updated_by_student'
          : 'student.photo_updated_by_staff',
      targetTable: 'students',
      targetId: actor.studentId,
    });

    revalidatePath('/admin');
    revalidatePath(`/s/${actor.schoolSlug}`, 'layout');

    return NextResponse.json({
      ok: true,
      data: {
        photo_path: storagePath,
        photo_url: getPublicAssetUrl(storagePath),
      },
    });
  }

  // kind === 'document'
  const currentDocs = parseStudentDocuments(student.documents);
  const check = validateStudentDocumentBuffer(bytes, file.size, currentDocs.length);
  if (!check.ok) {
    return NextResponse.json(
      { ok: false, error: { code: check.code, message: check.message } },
      { status: check.status }
    );
  }

  const label = sanitizePlainText(String(fd.get('label') ?? file.name ?? 'Supporting Document'), 120);
  if (label.length < 2) {
    return NextResponse.json(
      { ok: false, error: { code: 'VALIDATION', message: 'Enter a clear title for the document.' } },
      { status: 400 }
    );
  }
  const category = normalizeDocumentCategory(String(fd.get('category') ?? 'other'));
  const docId = crypto.randomUUID();
  const safeBase = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'doc';
  const storagePath = `${schoolId}/students/${actor.studentId}/docs/${Date.now()}-${safeBase}.${check.ext}`;

  if (!isLocalPreviewMode()) {
    const { error: uploadError } = await client.storage
      .from('school-private')
      .upload(storagePath, buffer, {
        contentType: check.mime,
        upsert: false,
      });
    if (uploadError) {
      return NextResponse.json(
        { ok: false, error: { code: 'UPLOAD_FAILED', message: 'Could not upload document.' } },
        { status: 500 }
      );
    }
  }

  const newDoc: StudentDocumentItem = {
    id: docId,
    label,
    category,
    storage_path: storagePath,
    mime_type: check.mime,
    size_bytes: file.size,
    uploaded_at: new Date().toISOString(),
    uploaded_by: actor.actorType,
  };
  const updatedDocs = [...currentDocs, newDoc];

  await client
    .from('students')
    .update({
      documents: updatedDocs,
      updated_at: new Date().toISOString(),
    })
    .eq('id', actor.studentId)
    .eq('school_id', schoolId);

  await writeAuditLog({
    schoolId,
    actorUserId: actor.actorUserId,
    action:
      actor.actorType === 'student'
        ? 'student.document_uploaded_by_student'
        : 'student.document_uploaded_by_staff',
    targetTable: 'students',
    targetId: actor.studentId,
  });

  revalidatePath('/admin');
  const docsWithUrls = await signDocs(client, schoolId, updatedDocs);
  return NextResponse.json({ ok: true, data: { documents: docsWithUrls } });
}

export async function DELETE(req: NextRequest) {
  let body: { student_id?: string; document_id?: string };
  try {
    body = (await req.json()) as { student_id?: string; document_id?: string };
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON request.' } },
      { status: 400 }
    );
  }

  const docId = String(body.document_id ?? '').trim();
  if (!docId) {
    return NextResponse.json(
      { ok: false, error: { code: 'VALIDATION', message: 'document_id is required.' } },
      { status: 400 }
    );
  }

  const actor = await resolveActor(req, body.student_id || null);
  if (!actor.ok) {
    return NextResponse.json(
      { ok: false, error: { code: 'UNAUTHORIZED', message: actor.message } },
      { status: actor.status }
    );
  }

  const { client, schoolId } = await getDbForSchool(actor.schoolId);
  const { data: student } = await client
    .from('students')
    .select('documents')
    .eq('id', actor.studentId)
    .eq('school_id', schoolId)
    .is('deleted_at', null)
    .maybeSingle();

  const currentDocs = parseStudentDocuments(student?.documents);
  const target = currentDocs.find((d) => d.id === docId);
  if (!target) {
    return NextResponse.json(
      { ok: false, error: { code: 'NOT_FOUND', message: 'Document not found.' } },
      { status: 404 }
    );
  }

  const remaining = currentDocs.filter((d) => d.id !== docId);
  await client
    .from('students')
    .update({ documents: remaining, updated_at: new Date().toISOString() })
    .eq('id', actor.studentId)
    .eq('school_id', schoolId);

  if (!isLocalPreviewMode() && target.storage_path.startsWith(`${schoolId}/`)) {
    await client.storage.from('school-private').remove([target.storage_path]).catch(() => {});
  }

  await writeAuditLog({
    schoolId,
    actorUserId: actor.actorUserId,
    action: 'student.document_removed',
    targetTable: 'students',
    targetId: actor.studentId,
  });

  revalidatePath('/admin');
  const docsWithUrls = await signDocs(client, schoolId, remaining);
  return NextResponse.json({ ok: true, data: { documents: docsWithUrls } });
}
