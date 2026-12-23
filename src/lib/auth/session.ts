import 'server-only';
import { cookies } from 'next/headers';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  isLocalPreviewMode,
  loadLocalPreviewTenant,
  LOCAL_PREVIEW_COOKIE,
} from '@/lib/tenant/local-preview';
import type { SchoolRole } from '@/types/database';

export const SUPER_ADMIN_SCHOOL_COOKIE = 'platform_active_school_slug';

export interface StaffSessionContext {
  userId: string;
  schoolId: string;
  role: SchoolRole;
  schoolName: string;
  schoolSlug: string;
  isSuperAdmin?: boolean;
}

/**
 * Derive current staff user's school_id and role strictly from Supabase Auth + school_members
 * (or platform_admins super-admin scope across any onboarded school, or local-preview cookie
 * when NEXT_PUBLIC_APP_ENV=local and Supabase is unconfigured).
 * Never trusts unauthenticated URL params or request bodies for school identity (CLAUDE.md Section 5.2).
 */
export async function getStaffContext(preferredSlug?: string): Promise<StaffSessionContext | null> {
  if (isLocalPreviewMode()) {
    const cookieStore = await cookies();
    const previewSlug = cookieStore.get(LOCAL_PREVIEW_COOKIE)?.value;
    if (!previewSlug) return null;
    const tenant = loadLocalPreviewTenant(previewSlug);
    if (!tenant) return null;
    return {
      userId: '00000000-0000-4000-8000-000000000001',
      schoolId: tenant.context.school.id,
      role: 'owner',
      schoolName: tenant.context.school.name,
      schoolSlug: tenant.context.school.slug,
      isSuperAdmin: true,
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const [memberRes, superAdminRes] = await Promise.all([
    supabase
      .from('school_members')
      .select('school_id, role, schools!inner(name, slug, status)')
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .limit(1)
      .maybeSingle(),
    supabase
      .from('platform_admins')
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const isSuperAdmin = Boolean(superAdminRes.data);

  // Verified platform super admins have RLS access across all onboarded schools.
  if (isSuperAdmin) {
    const cookieStore = await cookies();
    const targetSlug = (preferredSlug || cookieStore.get(SUPER_ADMIN_SCHOOL_COOKIE)?.value || '').trim();

    if (targetSlug) {
      const { data: targetSchool } = await supabase
        .from('schools')
        .select('id, name, slug, status')
        .eq('slug', targetSlug)
        .maybeSingle();

      if (targetSchool) {
        return {
          userId: user.id,
          schoolId: targetSchool.id,
          role: 'owner',
          schoolName: targetSchool.name,
          schoolSlug: targetSchool.slug,
          isSuperAdmin: true,
        };
      }
    }

    if (memberRes.data) {
      const school = memberRes.data.schools as unknown as { name: string; slug: string; status: string };
      return {
        userId: user.id,
        schoolId: memberRes.data.school_id,
        role: 'owner',
        schoolName: school.name,
        schoolSlug: school.slug,
        isSuperAdmin: true,
      };
    }

    const { data: fallbackSchool } = await supabase
      .from('schools')
      .select('id, name, slug, status')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!fallbackSchool) return null;
    return {
      userId: user.id,
      schoolId: fallbackSchool.id,
      role: 'owner',
      schoolName: fallbackSchool.name,
      schoolSlug: fallbackSchool.slug,
      isSuperAdmin: true,
    };
  }

  const member = memberRes.data;
  if (!member) return null;

  const school = member.schools as unknown as { name: string; slug: string; status: string };
  return {
    userId: user.id,
    schoolId: member.school_id,
    role: member.role as SchoolRole,
    schoolName: school.name,
    schoolSlug: school.slug,
    isSuperAdmin: false,
  };
}

export async function isCurrentUserSuperAdmin(): Promise<{ userId: string } | null> {
  if (isLocalPreviewMode()) {
    const cookieStore = await cookies();
    if (cookieStore.get(LOCAL_PREVIEW_COOKIE)?.value) {
      return { userId: '00000000-0000-4000-8000-000000000001' };
    }
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data } = await supabase
    .from('platform_admins')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!data) return null;
  return { userId: user.id };
}

export interface PendingStaffStatus {
  status: 'pending' | 'rejected';
  fullName: string;
  email: string;
  roleTitle: string;
  schoolName: string;
}

export async function getPendingStaffStatus(): Promise<PendingStaffStatus | null> {
  if (isLocalPreviewMode()) return null;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from('staff_profiles')
    .select('full_name, role_title, is_active, permissions, schools(name)')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (profile && !profile.is_active) {
    const perms = (profile.permissions ?? {}) as Record<string, unknown>;
    const status = perms.approval_status === 'rejected' ? 'rejected' : 'pending';
    const sch = profile.schools as unknown as { name?: string } | null;
    return {
      status,
      fullName: String(profile.full_name || user.user_metadata?.full_name || 'Staff Member'),
      email: String(user.email ?? perms.email ?? ''),
      roleTitle: String(profile.role_title || 'Staff'),
      schoolName: sch?.name ?? 'Your School',
    };
  }

  const metaStatus = user.user_metadata?.approval_status;
  if (metaStatus === 'pending' || metaStatus === 'rejected') {
    return {
      status: metaStatus,
      fullName: String(user.user_metadata?.full_name || 'Staff Member'),
      email: String(user.email ?? ''),
      roleTitle: String(user.user_metadata?.role_title || 'Staff'),
      schoolName: 'Your School',
    };
  }

  return null;
}
