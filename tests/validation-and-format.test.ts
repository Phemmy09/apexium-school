import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { formatNaira, normalizeNigerianPhone, formatLagosDate } from '@/lib/format';
import { onboardSchoolSchema, admissionSubmitSchema } from '@/lib/validation/schemas';
import { extractSubdomainSlug, RESERVED_SLUGS } from '@/lib/tenant/slugs';
import { detectAllowedFileSignature } from '@/lib/security/sanitize';

describe('Money & Date helpers (Nigeria / Africa/Lagos)', () => {
  it('formats integer kobo values cleanly in Naira', () => {
    expect(formatNaira(5000000)).toBe('₦50,000');
    expect(formatNaira(125050)).toBe('₦1,250.50');
    expect(formatNaira(0)).toBe('₦0');
  });

  it('normalizes Nigerian local numbers to E.164 format', () => {
    expect(normalizeNigerianPhone('08031234567')).toBe('+2348031234567');
    expect(normalizeNigerianPhone('+2348031234567')).toBe('+2348031234567');
    expect(normalizeNigerianPhone('2348031234567')).toBe('+2348031234567');
  });

  it('formats timestamps in Africa/Lagos timezone', () => {
    const out = formatLagosDate('2027-09-01T10:00:00.000Z');
    expect(out).toContain('2027');
  });
});

describe('Tenant slug & host resolution rules', () => {
  it('extracts valid school slug from platform subdomain and rejects reserved slugs', () => {
    expect(extractSubdomainSlug('golden-triumphant.schoolplatform.ng', 'schoolplatform.ng')).toBe(
      'golden-triumphant'
    );
    for (const reserved of RESERVED_SLUGS) {
      expect(extractSubdomainSlug(`${reserved}.schoolplatform.ng`, 'schoolplatform.ng')).toBeNull();
    }
    expect(extractSubdomainSlug('schoolplatform.ng', 'schoolplatform.ng')).toBeNull();
  });
});

describe('Golden Triumphant onboarding manifest & schemas', () => {
  it('validates schools/golden-triumphant.json cleanly against onboardSchoolSchema', () => {
    const raw = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'schools/golden-triumphant.json'), 'utf8')
    ) as unknown;
    const parsed = onboardSchoolSchema.parse(raw);
    expect(parsed.slug).toBe('golden-triumphant');
    expect(parsed.name).toBe('Golden Triumphant Montessori School');
    expect(parsed.secondary_name).toBe('Golden Triumphant College');
    expect(parsed.programs.length).toBe(3);
  });

  it('rejects admission submissions missing NDPA consent', () => {
    const res = admissionSubmitSchema.safeParse({
      school_slug: 'golden-triumphant',
      session_id: '11111111-1111-4111-8111-111111111111',
      student_first_name: 'Ada',
      student_last_name: 'Okafor',
      date_of_birth: '2021-03-10',
      gender: 'Female',
      section: 'Early Years / Montessori',
      class_applying: 'Nursery 1',
      parent_name: 'Mrs. Okafor',
      parent_phone: '08031234567',
      parent_email: 'okafor@example.com',
      home_address: '10 Victory Road',
      consent_accepted: false,
    });
    expect(res.success).toBe(false);
  });

  it('verifies file magic signatures rather than trusting extensions', () => {
    expect(detectAllowedFileSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(detectAllowedFileSignature(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe('image/png');
    expect(detectAllowedFileSignature(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBe('application/pdf');
    expect(detectAllowedFileSignature(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBeNull();
  });
});
