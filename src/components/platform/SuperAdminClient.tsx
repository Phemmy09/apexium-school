'use client';

import { useState } from 'react';
import Link from 'next/link';
import { KeyRound, LogOut, CheckCircle2, XCircle, Building2, Users, Plus } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { approveStaffAccountAction, rejectStaffAccountAction } from '@/app/actions/super-admin';
import { setSchoolLifecycleStatusAction } from '@/app/actions/admin';
import { formatLagosDate } from '@/lib/format';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChangePasswordModal } from '@/components/auth/ChangePasswordModal';

export interface SuperAdminSchoolRow {
  id: string;
  name: string;
  secondary_name: string | null;
  slug: string;
  status: 'trial' | 'active' | 'suspended' | 'cancelled';
  renews_on: string | null;
  created_at: string;
}

export interface PendingStaffRow {
  id: string;
  school_id: string;
  school_name: string;
  full_name: string;
  role_title: string;
  phone: string;
  email: string;
  requested_role: 'owner' | 'bursar' | 'editor';
  created_at: string;
}

function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export function SuperAdminClient({
  schools,
  pendingStaff,
  localPreview = false,
}: {
  schools: SuperAdminSchoolRow[];
  pendingStaff: PendingStaffRow[];
  localPreview?: boolean;
}) {
  const [tab, setTab] = useState<'approvals' | 'onboard' | 'schools'>(
    pendingStaff.length > 0 ? 'approvals' : 'schools'
  );
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Easy Onboard form state
  const [schoolName, setSchoolName] = useState('');
  const [schoolSlug, setSchoolSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [onboarding, setOnboarding] = useState(false);
  const [createdSchool, setCreatedSchool] = useState<{ slug: string; ownerStatus: string } | null>(null);

  async function handleSignOut() {
    if (localPreview) {
      await fetch('/api/admin/local-login', { method: 'DELETE' });
    } else {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    }
    window.location.reload();
  }

  async function handleApprove(row: PendingStaffRow, role: 'owner' | 'bursar' | 'editor') {
    setBusyId(row.id);
    setFeedback('');
    const res = await approveStaffAccountAction({ staffProfileId: row.id, grantRole: role });
    setBusyId(null);
    if (res.ok) {
      setFeedback(`Approved ${row.full_name} with "${role}" access for ${row.school_name}.`);
      window.location.reload();
    } else {
      setFeedback(res.error.message);
    }
  }

  async function handleReject(row: PendingStaffRow) {
    setBusyId(row.id);
    setFeedback('');
    const res = await rejectStaffAccountAction({ staffProfileId: row.id });
    setBusyId(null);
    if (res.ok) {
      setFeedback(`Declined access request for ${row.full_name}.`);
      window.location.reload();
    } else {
      setFeedback(res.error.message);
    }
  }

  async function handleOnboard(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOnboarding(true);
    setFeedback('');
    setCreatedSchool(null);
    const fd = new FormData(e.currentTarget);

    try {
      const res = await fetch('/api/super-admin/onboard-school', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: String(fd.get('name') ?? ''),
          secondary_name: String(fd.get('secondary_name') ?? ''),
          slug: String(fd.get('slug') ?? ''),
          motto: String(fd.get('motto') ?? ''),
          campus_address: String(fd.get('campus_address') ?? ''),
          contact_email: String(fd.get('contact_email') ?? ''),
          leadership_email: String(fd.get('leadership_email') ?? ''),
          phone_primary: String(fd.get('phone_primary') ?? ''),
          whatsapp_number: String(fd.get('whatsapp_number') ?? ''),
          preset: String(fd.get('preset') ?? 'unified'),
          owner_name: String(fd.get('owner_name') ?? ''),
          owner_password: String(fd.get('owner_password') ?? ''),
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { schoolId: string; slug: string; ownerStatus: string };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Failed onboarding school.');
      }
      setCreatedSchool({ slug: json.data.slug, ownerStatus: json.data.ownerStatus });
      setFeedback(`School "${schoolName}" onboarded and live immediately!`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Onboarding failed.');
    } finally {
      setOnboarding(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-950 text-white p-5 border border-amber-500/40">
        <div>
          <Badge variant="gold">Platform Owner</Badge>
          <h1 className="font-serif text-3xl font-bold text-amber-300 mt-1">
            Super Admin Console
          </h1>
          <p className="text-xs text-slate-300">
            Approve pending staff accounts, onboard new schools in one click, and manage every campus.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/" className="rounded-lg border border-white/25 px-3 py-2 text-xs font-semibold hover:bg-white/10">
            Platform Home
          </Link>
          <Button type="button" size="sm" variant="outline" onClick={() => setPasswordOpen(true)}>
            <KeyRound className="h-3.5 w-3.5" /> Change Password
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={handleSignOut}>
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </Button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('approvals')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold cursor-pointer ${
            tab === 'approvals' ? 'bg-slate-950 text-amber-300' : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Pending Staff Approvals
          <span className={`rounded-full px-2 py-0.5 text-[10px] ${pendingStaff.length > 0 ? 'bg-red-600 text-white' : 'bg-slate-200 text-slate-700'}`}>
            {pendingStaff.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setTab('onboard')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold cursor-pointer ${
            tab === 'onboard' ? 'bg-slate-950 text-amber-300' : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          <Plus className="h-3.5 w-3.5" /> Onboard New School
        </button>
        <button
          type="button"
          onClick={() => setTab('schools')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold cursor-pointer ${
            tab === 'schools' ? 'bg-slate-950 text-amber-300' : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" /> Schools Registry ({schools.length})
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-sm text-amber-950">
          {feedback}
        </div>
      )}

      {/* TAB 1: PENDING STAFF APPROVALS */}
      {tab === 'approvals' && (
        <div className="space-y-4">
          {pendingStaff.length === 0 ? (
            <Card className="text-center py-10 space-y-2">
              <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
              <h2 className="font-bold text-lg">No Pending Approvals</h2>
              <p className="text-sm text-slate-600">
                When staff create accounts on <code>/admin</code>, their requests appear here for instant approval.
              </p>
            </Card>
          ) : (
            pendingStaff.map((row) => (
              <Card key={row.id} className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-lg">{row.full_name}</strong>
                      <Badge variant="gold">Pending Approval</Badge>
                      <Badge variant="neutral">{row.school_name}</Badge>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      {row.role_title} • Requested: <strong>{row.requested_role}</strong>
                      {row.email ? ` • ${row.email}` : ''}
                      {row.phone ? ` • ${row.phone}` : ''} • {formatLagosDate(row.created_at)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyId === row.id}
                    onClick={() => handleApprove(row, 'owner')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve (Total Access / Owner)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="dark"
                    disabled={busyId === row.id}
                    onClick={() => handleApprove(row, 'bursar')}
                  >
                    Approve (Bursar)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyId === row.id}
                    onClick={() => handleApprove(row, 'editor')}
                  >
                    Approve (Teacher / Editor)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={busyId === row.id}
                    onClick={() => handleReject(row)}
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* TAB 2: EASY ONE-CLICK SCHOOL ONBOARDING WIZARD */}
      {tab === 'onboard' && (
        <Card className="space-y-5">
          <div>
            <Badge variant="gold">Zero-Code Setup</Badge>
            <h2 className="font-serif text-2xl font-bold mt-1">Onboard a New School</h2>
            <p className="text-xs text-slate-600">
              Automatically creates the school website, classes, core subjects/courses, academic session, 3 terms, fee schedule, auto-comments, and optional Owner account in one click.
            </p>
          </div>

          {createdSchool && (
            <div className="rounded-xl border-2 border-emerald-400 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-emerald-950">
                <strong>School Live:</strong> <code>/s/{createdSchool.slug}</code> (Owner: {createdSchool.ownerStatus.replace(/_/g, ' ')})
              </div>
              <div className="flex gap-2">
                <Link href={`/s/${createdSchool.slug}`} target="_blank" className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">
                  Open Website ↗
                </Link>
                <form action="/api/super-admin/select-school" method="POST">
                  <input type="hidden" name="slug" value={createdSchool.slug} />
                  <button type="submit" className="rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-bold text-amber-300 cursor-pointer">
                    Open Admin →
                  </button>
                </form>
              </div>
            </div>
          )}

          <form onSubmit={handleOnboard} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold mb-1">School Name *</label>
              <input
                name="name"
                value={schoolName}
                onChange={(e) => {
                  const val = e.target.value;
                  setSchoolName(val);
                  if (!slugTouched) setSchoolSlug(slugify(val));
                }}
                placeholder="e.g., Bright Future Academy"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Secondary / College Name (optional)</label>
              <input name="secondary_name" placeholder="e.g., Bright Future College" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">URL Slug *</label>
              <input
                name="slug"
                value={schoolSlug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSchoolSlug(slugify(e.target.value));
                }}
                placeholder="bright-future"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                required
              />
              <span className="text-[11px] text-slate-500">Live at /s/{schoolSlug || 'your-school'}</span>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">School Preset *</label>
              <select name="preset" defaultValue="unified" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="unified">Unified (Montessori / Nursery + Primary + College)</option>
                <option value="primary">Nursery &amp; Primary Only</option>
                <option value="secondary">Secondary College Only (JSS1–SS3)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Campus Address *</label>
              <input name="campus_address" placeholder="Street, Town, State, Nigeria" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">School Motto</label>
              <input name="motto" defaultValue="Excellence & Character" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">School Office Email *</label>
              <input type="email" name="contact_email" placeholder="office@school.com" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone Number *</label>
              <input name="phone_primary" placeholder="+2348012345678" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">WhatsApp Number (optional)</label>
              <input name="whatsapp_number" placeholder="Defaults to phone number" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>

            <div className="sm:col-span-2 border-t border-slate-200 pt-4 mt-1">
              <h3 className="font-bold text-sm mb-2">School Owner / Principal Login (Optional — instant access)</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <input name="owner_name" placeholder="Owner Full Name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <input type="email" name="leadership_email" placeholder="Owner Email" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <input type="password" name="owner_password" minLength={8} placeholder="Initial Password (min 8 chars)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Leave password blank to email a Supabase invitation instead, or set a password for immediate sign-in (owner can change it later).
              </p>
            </div>

            <div className="sm:col-span-2">
              <Button type="submit" disabled={onboarding} className="w-full">
                {onboarding ? 'Creating School...' : 'Onboard School & Launch Portal'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* TAB 3: SCHOOLS REGISTRY */}
      {tab === 'schools' && (
        <div className="grid gap-4">
          {schools.map((school) => (
            <Card key={school.id} className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <strong className="text-lg">{school.name}</strong>
                  <Badge variant={school.status === 'active' ? 'emerald' : school.status === 'suspended' ? 'urgent' : 'gold'}>
                    {school.status}
                  </Badge>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Slug: <code>{school.slug}</code> • Created {formatLagosDate(school.created_at)}
                  {school.renews_on ? ` • Renews ${formatLagosDate(school.renews_on)}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/s/${school.slug}`}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
                >
                  Open Site ↗
                </Link>
                <form action="/api/super-admin/select-school" method="POST">
                  <input type="hidden" name="slug" value={school.slug} />
                  <button
                    type="submit"
                    className="rounded-lg border border-amber-500/60 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
                  >
                    Open Admin →
                  </button>
                </form>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await setSchoolLifecycleStatusAction(
                      school.id,
                      school.status === 'suspended' ? 'active' : 'suspended'
                    );
                    if (res.ok) window.location.reload();
                    else setFeedback(res.error.message);
                  }}
                  className="rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-semibold text-amber-300 cursor-pointer"
                >
                  {school.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} localPreview={localPreview} />
    </div>
  );
}
