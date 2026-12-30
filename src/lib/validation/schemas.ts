import { z } from 'zod';
import { normalizeNigerianPhone } from '@/lib/format';
import { RESERVED_SLUGS } from '@/lib/tenant/slugs';

export const e164PhoneSchema = z
  .string()
  .trim()
  .transform((val) => normalizeNigerianPhone(val))
  .refine((val) => /^\+[1-9][0-9]{7,14}$/.test(val), {
    message: 'Enter a valid phone number (e.g., +2348012345678 or 08012345678).',
  });

export const admissionSubmitSchema = z.object({
  school_slug: z.string().min(2).max(63),
  session_id: z.string().uuid(),
  student_first_name: z.string().trim().min(1).max(100),
  student_last_name: z.string().trim().min(1).max(100),
  student_other_name: z.string().trim().max(100).optional().default(''),
  date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  gender: z.enum(['Female', 'Male']),
  section: z.string().trim().min(2).max(100),
  class_applying: z.string().trim().min(2).max(80),
  previous_school: z.string().trim().max(150).optional().default(''),
  parent_name: z.string().trim().min(2).max(120),
  parent_relationship: z.string().trim().min(2).max(60).default('Parent / Guardian'),
  parent_phone: e164PhoneSchema,
  parent_email: z.string().trim().email().max(160),
  parent_date_of_birth: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Use YYYY-MM-DD format'),
  home_address: z.string().trim().min(4).max(300),
  medical_notes: z.string().trim().max(600).optional().default(''),
  consent_accepted: z.literal(true, {
    message: 'You must accept the school privacy notice to submit.',
  }),
  turnstile_token: z.string().optional().default(''),
  honeypot: z.string().max(0, 'Bot submission rejected').optional().default(''),
});

export const admissionStatusLookupSchema = z.object({
  school_slug: z.string().min(2).max(63),
  application_number: z.string().trim().min(6).max(40),
  parent_phone: e164PhoneSchema,
});

export const contactMessageSchema = z.object({
  school_slug: z.string().min(2).max(63),
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().max(30).optional().default(''),
  subject: z.string().trim().min(2).max(160),
  message: z.string().trim().min(3).max(2500),
  turnstile_token: z.string().optional().default(''),
  honeypot: z.string().max(0).optional().default(''),
});

export const paymentInitSchema = z.object({
  school_slug: z.string().min(2).max(63),
  fee_item_id: z.string().uuid(),
  payer_name: z.string().trim().min(2).max(120),
  payer_email: z.string().trim().email().max(160),
  payer_phone: e164PhoneSchema,
  student_name: z.string().trim().min(2).max(140),
  student_class: z.string().trim().min(2).max(80),
  turnstile_token: z.string().optional().default(''),
});

export const noticeWriteSchema = z.object({
  title: z.string().trim().min(3).max(200),
  body: z.string().trim().min(3).max(5000),
  category: z.string().trim().min(2).max(60).default('general'),
  status: z.enum(['draft', 'published', 'archived']).default('published'),
  pinned: z.boolean().default(false),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export const onboardSchoolSchema = z.object({
  name: z.string().trim().min(3).max(160),
  secondary_name: z.string().trim().max(160).nullable().optional(),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/)
    .refine((s) => !RESERVED_SLUGS.has(s), 'Slug is reserved'),
  status: z.enum(['trial', 'active']).default('active'),
  domain: z.string().trim().toLowerCase().optional(),
  owner_email: z.string().trim().email(),
  colors: z
    .object({
      primary: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      primaryLight: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      surfaceDark: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      surfaceLight: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    })
    .optional(),
  tagline: z.string().trim().max(200).optional().default(''),
  motto: z.string().trim().max(200).optional().default(''),
  vision: z.string().trim().max(1000).optional().default(''),
  mission: z.string().trim().max(1000).optional().default(''),
  campus_address: z.string().trim().max(300).optional().default(''),
  same_campus_note: z.string().trim().max(300).optional().default(''),
  contact_email: z.string().trim().email(),
  leadership_email: z.string().trim().email().optional().default(''),
  phone_primary: z.string().trim().max(40).optional().default(''),
  whatsapp_number: z.string().trim().max(40).optional().default(''),
  social_links: z.record(z.string(), z.string()).optional().default({}),
  school_code: z.string().trim().max(60).optional().default(''),
  paystack_subaccount_code: z.string().trim().optional().default(''),
  bank_payment_instructions: z.string().trim().max(1500).optional().default(''),
  logo_asset_file: z.string().optional(),
  leadership: z
    .array(
      z.object({
        full_name: z.string().min(2).max(120),
        title: z.string().min(2).max(120),
        bio: z.string().max(2000),
        email: z.string().optional().default(''),
        photo_asset_file: z.string().optional(),
      })
    )
    .optional()
    .default([]),
  programs: z
    .array(
      z.object({
        slug: z.string().regex(/^[a-z0-9-]+$/),
        title: z.string().min(2).max(120),
        age_or_grade_range: z.string().max(80),
        summary: z.string().max(1500),
        curriculum_highlights: z.array(z.string()),
        class_levels: z.array(z.string()),
      })
    )
    .optional()
    .default([]),
  admission_session: z
    .object({
      name: z.string().min(3).max(140),
      starts_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      is_open: z.boolean().default(true),
      application_fee_kobo: z.number().int().nonnegative().default(0),
    })
    .optional(),
  fee_items: z
    .array(
      z.object({
        section: z.string().min(2).max(100),
        class_group: z.string().min(2).max(120),
        title: z.string().min(2).max(140),
        amount_kobo: z.number().int().positive(),
        levy_kobo: z.number().int().nonnegative().default(0),
        notes: z.string().max(400).default(''),
      })
    )
    .optional()
    .default([]),
  gallery: z
    .array(
      z.object({
        title: z.string().min(2).max(160),
        caption: z.string().max(500).default(''),
        category: z.string().max(60).default('Events'),
        media_type: z.enum(['image', 'video']).default('image'),
        asset_file: z.string().optional(),
        external_url: z.string().optional(),
        is_featured: z.boolean().default(false),
      })
    )
    .optional()
    .default([]),
  notices: z
    .array(
      z.object({
        title: z.string().min(3).max(200),
        body: z.string().min(3).max(4000),
        category: z.string().default('general'),
        pinned: z.boolean().default(false),
        event_date: z.string().optional(),
      })
    )
    .optional()
    .default([]),
});
