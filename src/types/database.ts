export type SchoolStatus = 'trial' | 'active' | 'suspended' | 'cancelled';
export type SchoolRole = 'owner' | 'bursar' | 'editor' | 'viewer';
export type NoticeStatus = 'draft' | 'published' | 'archived';
export type ApplicationStatus =
  | 'pending'
  | 'under_review'
  | 'interview_scheduled'
  | 'admitted'
  | 'waitlisted'
  | 'declined';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'needs_review';
export type InvoiceStatus = 'draft' | 'issued' | 'partially_paid' | 'paid' | 'void';
export type SyncStatus = 'synced' | 'pending_sync' | 'conflict';

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export interface School {
  id: string;
  name: string;
  secondary_name: string | null;
  slug: string;
  status: SchoolStatus;
  plan_id: string | null;
  trial_ends_at: string | null;
  renews_on: string | null;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface SchoolColors {
  primary: string;
  primaryLight: string;
  surfaceDark: string;
  surfaceLight: string;
  accent: string;
}

export interface SchoolSocialLinks {
  facebook?: string;
  instagram?: string;
  tiktok?: string;
  youtube?: string;
  x?: string;
}

export interface SchoolFeatureFlags {
  paystack_enabled: boolean;
  monnify_enabled: boolean;
  admissions_open: boolean;
  portal_enabled: boolean;
}

export interface PortalOtherToggles {
  limit_archives_to_admins: boolean;
  limit_timeline_to_admins: boolean;
  only_admins_student_chart: boolean;
  show_first_name_first: boolean;
  restrict_cbt_to_creator: boolean;
  show_student_photos_on_reports: boolean;
  enable_exam_api_access: boolean;
  currency_code?: 'NGN' | 'GHS' | 'KES' | 'ZAR' | 'GBP' | 'USD';
  billing_plan?: { tierId: string; cycle: string };
  region?: {
    countryCode: string;
    countryName: string;
    currencyCode: 'NGN' | 'GHS' | 'KES' | 'ZAR' | 'GBP' | 'USD';
    timezone: string;
  };
  attendance_config?: {
    campus_lat: number | null;
    campus_lng: number | null;
    geofence_radius_m: number;
    cutoff_time_lagos: string;
    enforce_geofence: boolean;
    enforce_device_lock: boolean;
    require_rotating_qr: boolean;
    notify_parents_on_arrival: boolean;
  };
}

export interface SchoolSettings {
  id: string;
  school_id: string;
  logo_path: string | null;
  stamp_path?: string | null;
  principal_signature_path?: string | null;
  colors: SchoolColors;
  tagline: string;
  motto: string;
  vision: string;
  mission: string;
  campus_address: string;
  same_campus_note: string;
  contact_email: string;
  leadership_email: string;
  phone_primary: string;
  whatsapp_number: string;
  social_links: SchoolSocialLinks;
  school_code: string;
  paystack_subaccount_code: string;
  monnify_subaccount_code?: string;
  bank_account_number?: string;
  bank_name?: string;
  bank_payment_instructions: string;
  privacy_notice: string;
  ca1_max?: number;
  ca2_max?: number;
  exam_max?: number;
  use_result_pins?: boolean;
  ai_token_balance?: number;
  campus_count?: number;
  ai_credit_pack?: 'standard' | 'growth' | 'enterprise';
  portal_toggles?: PortalOtherToggles;
  feature_flags: SchoolFeatureFlags;
}

export interface LeadershipProfile {
  id: string;
  school_id: string;
  full_name: string;
  title: string;
  bio: string;
  photo_path: string | null;
  email: string;
  sort_order: number;
}

export interface Program {
  id: string;
  school_id: string;
  slug: string;
  title: string;
  age_or_grade_range: string;
  summary: string;
  curriculum_highlights: string[];
  class_levels: string[];
  sort_order: number;
}

export interface Notice {
  id: string;
  school_id: string;
  title: string;
  body: string;
  category: string;
  status: NoticeStatus;
  pinned: boolean;
  event_date: string | null;
  published_at: string | null;
  created_at: string;
}

export interface GalleryItem {
  id: string;
  school_id: string;
  album_id: string | null;
  title: string;
  caption: string;
  category: string;
  media_type: 'image' | 'video';
  storage_path: string | null;
  external_url: string | null;
  is_featured: boolean;
  created_at: string;
}

export interface AdmissionSession {
  id: string;
  school_id: string;
  name: string;
  starts_on: string | null;
  is_open: boolean;
  application_fee_kobo: number;
}

export interface FeeItem {
  id: string;
  school_id: string;
  section: string;
  class_group: string;
  title: string;
  amount_kobo: number;
  levy_kobo: number;
  notes: string;
  is_active: boolean;
  sort_order: number;
}

export interface SchoolContext {
  school: School;
  settings: SchoolSettings;
}
