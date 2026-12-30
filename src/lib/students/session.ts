import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';

export const STUDENT_SESSION_COOKIE = 'apx_stu_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface StudentSessionPayload {
  schoolId: string;
  schoolSlug: string;
  studentId: string;
  exp: number;
}

function getSigningKey(): Buffer {
  const baseSecret =
    process.env.STUDENT_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.CRON_SECRET ||
    'local-dev-student-portal-secret';
  return crypto.createHash('sha256').update(`apexium-student-v1:${baseSecret}`).digest();
}

export function hashStudentPortalPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyStudentPortalPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hexHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function createStudentSessionToken(
  input: { schoolId: string; schoolSlug: string; studentId: string },
  ttlMs = SESSION_TTL_MS
): string {
  const payload: StudentSessionPayload = {
    schoolId: input.schoolId,
    schoolSlug: input.schoolSlug,
    studentId: input.studentId,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningKey())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyStudentSessionToken(
  token: string | undefined | null,
  expectedSchoolSlug?: string
): StudentSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getSigningKey())
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as Partial<StudentSessionPayload>;

    if (
      !decoded ||
      typeof decoded.schoolId !== 'string' ||
      typeof decoded.schoolSlug !== 'string' ||
      typeof decoded.studentId !== 'string' ||
      typeof decoded.exp !== 'number'
    ) {
      return null;
    }

    if (decoded.exp <= Date.now()) return null;
    if (expectedSchoolSlug && decoded.schoolSlug !== expectedSchoolSlug) return null;

    return decoded as StudentSessionPayload;
  } catch {
    return null;
  }
}

export function getStudentPortalSession(
  req: NextRequest,
  expectedSchoolSlug?: string
): StudentSessionPayload | null {
  const token = req.cookies.get(STUDENT_SESSION_COOKIE)?.value;
  return verifyStudentSessionToken(token, expectedSchoolSlug);
}

export function attachStudentSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(STUDENT_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearStudentSessionCookie(res: NextResponse): void {
  res.cookies.set(STUDENT_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}
