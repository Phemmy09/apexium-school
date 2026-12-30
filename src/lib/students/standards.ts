import { detectAllowedFileSignature, extensionForMime, type AllowedUploadMime } from '@/lib/security/sanitize';
import type { StudentDocumentCategory, StudentDocumentItem, StudentRow } from '@/lib/ledger/types';

export const STUDENT_PHOTO_STANDARDS = {
  allowedMimes: ['image/jpeg', 'image/png', 'image/webp'] as const,
  maxBytes: 2 * 1024 * 1024, // 2 MB
  minWidth: 200,
  minHeight: 240,
  targetWidth: 400,
  targetHeight: 480, // 5:6 official passport portrait aspect ratio
} as const;

export const STUDENT_DOCUMENT_STANDARDS = {
  allowedMimes: ['application/pdf', 'image/jpeg', 'image/png'] as const,
  maxBytes: 5 * 1024 * 1024, // 5 MB
  maxCount: 10,
  categories: [
    { value: 'birth_certificate', label: 'Birth Certificate' },
    { value: 'medical_record', label: 'Medical / Immunization Record' },
    { value: 'academic_transcript', label: 'Previous Academic Transcript' },
    { value: 'identification', label: 'Identification Document' },
    { value: 'other', label: 'Other Supporting Record' },
  ] as ReadonlyArray<{ value: StudentDocumentCategory; label: string }>,
} as const;

export const BLOOD_GROUPS = ['', 'O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] as const;
export const GENOTYPES = ['', 'AA', 'AS', 'AC', 'SS', 'SC'] as const;

const VALID_DOC_CATEGORIES = new Set<string>(
  STUDENT_DOCUMENT_STANDARDS.categories.map((c) => c.value)
);

export function normalizeDocumentCategory(input: string): StudentDocumentCategory {
  if (VALID_DOC_CATEGORIES.has(input)) {
    return input as StudentDocumentCategory;
  }
  return 'other';
}

export function getDocumentCategoryLabel(category: string): string {
  return (
    STUDENT_DOCUMENT_STANDARDS.categories.find((c) => c.value === category)?.label ??
    'Supporting Document'
  );
}

export type FileValidationResult =
  | { ok: true; mime: AllowedUploadMime; ext: string }
  | { ok: false; status: number; code: string; message: string };

export function validatePassportPhotoBuffer(
  bytes: Uint8Array,
  byteLength: number
): FileValidationResult {
  if (!byteLength || byteLength <= 0 || bytes.length === 0) {
    return {
      ok: false,
      status: 400,
      code: 'EMPTY_FILE',
      message: 'Please select a valid passport photograph file.',
    };
  }
  if (byteLength > STUDENT_PHOTO_STANDARDS.maxBytes) {
    return {
      ok: false,
      status: 413,
      code: 'FILE_TOO_LARGE',
      message: 'Passport photograph must not exceed 2 MB.',
    };
  }
  const detected = detectAllowedFileSignature(bytes);
  if (
    !detected ||
    !(STUDENT_PHOTO_STANDARDS.allowedMimes as readonly string[]).includes(detected)
  ) {
    return {
      ok: false,
      status: 415,
      code: 'INVALID_PHOTO_FORMAT',
      message: 'Passport photograph must be a genuine JPEG, PNG, or WebP image file.',
    };
  }
  return { ok: true, mime: detected, ext: extensionForMime(detected) };
}

export function validateStudentDocumentBuffer(
  bytes: Uint8Array,
  byteLength: number,
  existingCount: number
): FileValidationResult {
  if (existingCount >= STUDENT_DOCUMENT_STANDARDS.maxCount) {
    return {
      ok: false,
      status: 400,
      code: 'MAX_DOCUMENTS_REACHED',
      message: `A maximum of ${STUDENT_DOCUMENT_STANDARDS.maxCount} compliant documents may be stored per student.`,
    };
  }
  if (!byteLength || byteLength <= 0 || bytes.length === 0) {
    return {
      ok: false,
      status: 400,
      code: 'EMPTY_FILE',
      message: 'Please select a valid document file.',
    };
  }
  if (byteLength > STUDENT_DOCUMENT_STANDARDS.maxBytes) {
    return {
      ok: false,
      status: 413,
      code: 'FILE_TOO_LARGE',
      message: 'Supporting document must not exceed 5 MB.',
    };
  }
  const detected = detectAllowedFileSignature(bytes);
  if (
    !detected ||
    !(STUDENT_DOCUMENT_STANDARDS.allowedMimes as readonly string[]).includes(detected)
  ) {
    return {
      ok: false,
      status: 415,
      code: 'INVALID_DOCUMENT_FORMAT',
      message: 'Supporting documents must be genuine PDF, JPEG, or PNG files.',
    };
  }
  return { ok: true, mime: detected, ext: extensionForMime(detected) };
}

export function parseStudentDocuments(raw: unknown): StudentDocumentItem[] {
  if (!Array.isArray(raw)) return [];
  const out: StudentDocumentItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id : '';
    const storagePath = typeof obj.storage_path === 'string' ? obj.storage_path : '';
    if (!id || !storagePath) continue;
    out.push({
      id,
      label: typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : 'Document',
      category: normalizeDocumentCategory(String(obj.category ?? 'other')),
      storage_path: storagePath,
      mime_type: typeof obj.mime_type === 'string' ? obj.mime_type : 'application/pdf',
      size_bytes: typeof obj.size_bytes === 'number' && Number.isFinite(obj.size_bytes) ? obj.size_bytes : 0,
      uploaded_at: typeof obj.uploaded_at === 'string' ? obj.uploaded_at : '',
      uploaded_by: obj.uploaded_by === 'student' ? 'student' : 'staff',
      signed_url: typeof obj.signed_url === 'string' ? obj.signed_url : undefined,
    });
  }
  return out;
}

export function normalizeIsoDateOrNull(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const currentYear = new Date().getUTCFullYear();
  if (!Number.isInteger(year) || year < 1920 || year > currentYear) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(day) || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/**
 * Strip sensitive credentials (`portal_password_hash`) before sending a student row
 * to any browser component or API response.
 */
export function sanitizeStudentRowForClient(
  row: Record<string, unknown>,
  photoUrl: string | null
): StudentRow {
  const documents = parseStudentDocuments(row.documents);
  return {
    id: String(row.id ?? ''),
    school_id: String(row.school_id ?? ''),
    admission_number: String(row.admission_number ?? ''),
    first_name: String(row.first_name ?? ''),
    last_name: String(row.last_name ?? ''),
    other_name: String(row.other_name ?? ''),
    gender: row.gender === 'Male' ? 'Male' : 'Female',
    section: String(row.section ?? ''),
    class_name: String(row.class_name ?? ''),
    arm_name: String(row.arm_name ?? 'A'),
    photo_path: typeof row.photo_path === 'string' && row.photo_path.trim() ? row.photo_path : null,
    photo_url: photoUrl,
    guardian_name: String(row.guardian_name ?? ''),
    guardian_phone: String(row.guardian_phone ?? ''),
    guardian_email: String(row.guardian_email ?? ''),
    qr_token: String(row.qr_token ?? ''),
    attendance_restricted: Boolean(row.attendance_restricted),
    status:
      row.status === 'graduated' || row.status === 'withdrawn' ? row.status : 'active',
    date_of_birth: normalizeIsoDateOrNull(row.date_of_birth),
    guardian_date_of_birth: normalizeIsoDateOrNull(row.guardian_date_of_birth),
    blood_group: String(row.blood_group ?? ''),
    genotype: String(row.genotype ?? ''),
    home_address: String(row.home_address ?? ''),
    medical_notes: String(row.medical_notes ?? ''),
    emergency_contact_phone: String(row.emergency_contact_phone ?? ''),
    student_email: String(row.student_email ?? ''),
    documents,
    has_portal_account: Boolean(row.portal_password_hash),
  };
}

export function formatStudentFullName(student: {
  first_name: string;
  other_name?: string;
  last_name: string;
}): string {
  return [student.first_name, student.other_name, student.last_name]
    .map((p) => (p ?? '').trim())
    .filter(Boolean)
    .join(' ');
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
