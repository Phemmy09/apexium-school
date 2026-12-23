import { isCurrentUserSuperAdmin } from '@/lib/auth/session';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isLocalPreviewMode } from '@/lib/tenant/local-preview';
import { StaffLoginCard } from '@/components/admin/StaffLoginCard';
import {
  SuperAdminClient,
  type PendingStaffRow,
  type SuperAdminSchoolRow,
} from '@/components/platform/SuperAdminClient';

export const dynamic = 'force-dynamic';

export default async function SuperAdminPage() {
  const localPreview = isLocalPreviewMode();
  const superAdmin = await isCurrentUserSuperAdmin();

  if (!superAdmin) {
    return (
      <div className="min-h-screen bg-slate-950 px-4 py-16 text-slate-900">
        <div className="mx-auto max-w-md mb-6 text-center text-amber-300">
          <h1 className="font-serif text-3xl font-bold">Platform Super Admin</h1>
          <p className="text-xs text-slate-400 mt-1">
            Sign in with a platform admin account or use Forgot Password to recover access.
          </p>
        </div>
        <StaffLoginCard
          localPreviewAvailable={localPreview}
          allowStaffSignup={false}
          title="Super Admin Sign In"
        />
      </div>
    );
  }

  let schools: SuperAdminSchoolRow[] = [];
  let pendingStaff: PendingStaffRow[] = [];

  if (!localPreview) {
    const admin = createSupabaseAdminClient();
    const [schoolsRes, staffRes] = await Promise.all([
      admin
        .from('schools')
        .select('id, name, secondary_name, slug, status, renews_on, created_at')
        .order('created_at', { ascending: false })
        .limit(100),
      admin
        .from('staff_profiles')
        .select('id, school_id, full_name, role_title, phone, permissions, is_active, created_at, schools(name)')
        .eq('is_active', false)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    schools = (schoolsRes.data ?? []) as SuperAdminSchoolRow[];
    pendingStaff = ((staffRes.data ?? []) as Array<{
      id: string;
      school_id: string;
      full_name: string;
      role_title: string;
      phone: string;
      permissions: Record<string, unknown> | null;
      created_at: string;
      schools: { name?: string } | null;
    }>)
      .filter((r) => (r.permissions?.approval_status ?? 'pending') === 'pending')
      .map((r) => ({
        id: r.id,
        school_id: r.school_id,
        school_name: r.schools?.name ?? 'School',
        full_name: r.full_name,
        role_title: r.role_title,
        phone: r.phone ?? '',
        email: typeof r.permissions?.email === 'string' ? r.permissions.email : '',
        requested_role:
          r.permissions?.requested_role === 'owner' || r.permissions?.requested_role === 'bursar'
            ? r.permissions.requested_role
            : 'editor',
        created_at: r.created_at,
      }));
  }

  return (
    <div className="min-h-screen bg-[#faf7f0] px-4 py-10">
      <SuperAdminClient schools={schools} pendingStaff={pendingStaff} localPreview={localPreview} />
    </div>
  );
}
