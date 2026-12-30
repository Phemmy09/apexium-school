import { describe, it, expect } from 'vitest';
import { detectAllowedFileSignature } from '@/lib/security/sanitize';
import {
  validatePassportPhotoBuffer,
  validateStudentDocumentBuffer,
  sanitizeStudentRowForClient,
  normalizeIsoDateOrNull,
} from '@/lib/students/standards';
import {
  hashStudentPortalPassword,
  verifyStudentPortalPassword,
  createStudentSessionToken,
  verifyStudentSessionToken,
} from '@/lib/students/session';
import {
  isBirthdayOnDate,
  daysUntilNextBirthday,
  formatBirthdayMonthDay,
  computeSchoolBirthdays,
} from '@/lib/birthdays';

describe('file signature compliance', () => {
  it('detects JPEG, PNG, WebP, and PDF magic bytes', () => {
    expect(detectAllowedFileSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(detectAllowedFileSignature(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe('image/png');
    expect(detectAllowedFileSignature(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBe('application/pdf');

    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, // RIFF
      0x24, 0x00, 0x00, 0x00,
      0x57, 0x45, 0x42, 0x50, // WEBP
    ]);
    expect(detectAllowedFileSignature(webp)).toBe('image/webp');
  });

  it('rejects non-WebP RIFF files and spoofed scripts', () => {
    const wav = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, // RIFF
      0x24, 0x00, 0x00, 0x00,
      0x57, 0x41, 0x56, 0x45, // WAVE
    ]);
    expect(detectAllowedFileSignature(wav)).toBeNull();
    expect(detectAllowedFileSignature(new TextEncoder().encode('<html>evil</html>'))).toBeNull();
  });

  it('enforces passport photo and supporting document compliance limits', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]);
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

    expect(validatePassportPhotoBuffer(jpeg, 1024).ok).toBe(true);
    expect(validatePassportPhotoBuffer(webp, 1024).ok).toBe(true);
    expect(validatePassportPhotoBuffer(pdf, 1024).ok).toBe(false);
    expect(validatePassportPhotoBuffer(jpeg, 3 * 1024 * 1024).ok).toBe(false);

    expect(validateStudentDocumentBuffer(pdf, 1024, 0).ok).toBe(true);
    expect(validateStudentDocumentBuffer(jpeg, 1024, 9).ok).toBe(true);
    expect(validateStudentDocumentBuffer(webp, 1024, 0).ok).toBe(false);
    expect(validateStudentDocumentBuffer(pdf, 6 * 1024 * 1024, 0).ok).toBe(false);
    expect(validateStudentDocumentBuffer(pdf, 1024, 10).ok).toBe(false);
  });
});

describe('student portal credentials and sanitization', () => {
  it('hashes and verifies portal passwords securely', () => {
    const hash = hashStudentPortalPassword('GoldenPass123');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(verifyStudentPortalPassword('GoldenPass123', hash)).toBe(true);
    expect(verifyStudentPortalPassword('WrongPassword', hash)).toBe(false);
    expect(verifyStudentPortalPassword('GoldenPass123', null)).toBe(false);
  });

  it('signs and verifies school-scoped session tokens', () => {
    const token = createStudentSessionToken({
      schoolId: 'sch-1',
      schoolSlug: 'golden-triumphant',
      studentId: 'stu-1',
    });

    const ok = verifyStudentSessionToken(token, 'golden-triumphant');
    expect(ok?.studentId).toBe('stu-1');
    expect(verifyStudentSessionToken(token, 'other-school')).toBeNull();
    expect(verifyStudentSessionToken(`${token}x`, 'golden-triumphant')).toBeNull();

    const expired = createStudentSessionToken(
      { schoolId: 'sch-1', schoolSlug: 'golden-triumphant', studentId: 'stu-1' },
      -1000
    );
    expect(verifyStudentSessionToken(expired, 'golden-triumphant')).toBeNull();
  });

  it('strips portal_password_hash and normalizes DOB safely', () => {
    const safe = sanitizeStudentRowForClient(
      {
        id: 's1',
        school_id: 'sch-1',
        admission_number: 'GT-2027-001',
        first_name: 'Ada',
        last_name: 'Okafor',
        other_name: 'Ngozi',
        gender: 'Female',
        section: 'Primary',
        class_name: 'Basic 3',
        arm_name: 'A',
        photo_path: 'sch-1/students/s1/passport.jpg',
        date_of_birth: '2016-12-30',
        guardian_date_of_birth: '1988-05-14',
        portal_password_hash: 'scrypt$secret$hash',
        documents: [],
      },
      'https://cdn.example/passport.jpg'
    );

    expect(safe.has_portal_account).toBe(true);
    expect('portal_password_hash' in safe).toBe(false);
    expect(safe.date_of_birth).toBe('2016-12-30');
    expect(safe.guardian_date_of_birth).toBe('1988-05-14');
    expect(normalizeIsoDateOrNull('2015-02-30')).toBeNull();
    expect(normalizeIsoDateOrNull('1899-01-01')).toBeNull();
  });
});

describe('multi-tenant birthday engine', () => {
  it('matches birthdays including Feb 29 leap-year handling', () => {
    expect(isBirthdayOnDate('2015-12-30', 2026, 12, 30)).toBe(true);
    expect(isBirthdayOnDate('2015-12-30', 2026, 12, 29)).toBe(false);
    expect(isBirthdayOnDate('2016-02-29', 2026, 2, 28)).toBe(true);
    expect(isBirthdayOnDate('2016-02-29', 2028, 2, 29)).toBe(true);
    expect(isBirthdayOnDate('2016-02-29', 2028, 2, 28)).toBe(false);
  });

  it('computes days until next birthday and privacy-safe labels', () => {
    expect(daysUntilNextBirthday('2015-12-30', 2026, 12, 30)).toBe(0);
    expect(daysUntilNextBirthday('2015-01-02', 2026, 12, 30)).toBe(3);
    expect(formatBirthdayMonthDay('1990-07-14')).toBe('July 14');
  });

  it('groups today and upcoming celebrants across students, staff, leadership, and guardians', () => {
    const summary = computeSchoolBirthdays({
      timezone: 'Africa/Lagos',
      now: new Date('2026-12-30T10:00:00Z'),
      windowDays: 30,
      students: [
        {
          id: 's1',
          first_name: 'Tunde',
          last_name: 'Bello',
          class_name: 'Basic 5',
          date_of_birth: '2016-12-30',
          guardian_name: 'Mr. Bello',
          guardian_date_of_birth: '1984-01-05',
          guardian_email: 'bello@example.com',
        },
        {
          id: 's2',
          first_name: 'Chidi',
          last_name: 'Eze',
          class_name: 'JSS1',
          date_of_birth: null,
        },
      ],
      staffProfiles: [
        {
          id: 'st1',
          full_name: 'Mrs. Adeyemi',
          role_title: 'Mathematics Teacher',
          date_of_birth: '1989-12-30',
          email: 'adeyemi@example.com',
        },
      ],
    });

    expect(summary.todayCelebrants.length).toBe(2);
    const stuCel = summary.todayCelebrants.find((c) => c.personType === 'student');
    expect(stuCel?.publicDisplayName).toBe('Tunde B.');
    expect(summary.upcomingCelebrants.length).toBe(1);
    expect(summary.upcomingCelebrants[0]?.fullName).toBe('Mr. Bello');
    expect(summary.upcomingCelebrants[0]?.daysUntil).toBe(6);
    expect(summary.missingDobCounts.students).toBe(1);
    expect(summary.missingDobCounts.staff).toBe(0);
  });
});
