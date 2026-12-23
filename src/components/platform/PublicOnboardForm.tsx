'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Globe, LayoutDashboard, GraduationCap, ArrowRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TurnstileWidget } from '@/components/security/TurnstileWidget';

const PRESETS = [
  {
    id: 'unified' as const,
    title: 'Unified Campus (Montessori + Primary + College)',
    desc: 'Creche through S.S III with all 3 academic sections, classes, subjects, and fee templates.',
  },
  {
    id: 'primary' as const,
    title: 'Nursery & Primary School',
    desc: 'Creche through Basic 6 with phonics, numeracy, and Common Entrance readiness.',
  },
  {
    id: 'secondary' as const,
    title: 'Secondary College (JSS1–SS3)',
    desc: 'Junior and Senior Secondary with BECE, WAEC, NECO, and CBT exam setup.',
  },
];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 48);
}

export function PublicOnboardForm({ platformDomain }: { platformDomain: string }) {
  const [schoolName, setSchoolName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [preset, setPreset] = useState<'unified' | 'primary' | 'secondary'>('unified');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileKey, setTurnstileKey] = useState(0);
  const [result, setResult] = useState<{
    name: string;
    slug: string;
    websiteUrl: string;
    portalUrl: string;
    adminUrl: string;
    ownerEmail: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setErrorMsg('');
    setSubmitting(true);

    const fd = new FormData(form);
    const pwd = String(fd.get('owner_password') ?? '');
    const confirm = String(fd.get('confirm_password') ?? '');
    if (pwd !== confirm) {
      setErrorMsg('Owner passwords do not match.');
      setSubmitting(false);
      return;
    }

    const ownerEmail = String(fd.get('leadership_email') ?? '').trim();

    try {
      const res = await fetch('/api/onboard-school', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: schoolName.trim(),
          secondary_name: String(fd.get('secondary_name') ?? '').trim(),
          slug: slug.trim().toLowerCase(),
          motto: String(fd.get('motto') ?? '').trim() || 'Excellence & Character',
          campus_address: String(fd.get('campus_address') ?? '').trim(),
          contact_email: String(fd.get('contact_email') ?? '').trim(),
          phone_primary: String(fd.get('phone_primary') ?? '').trim(),
          whatsapp_number: String(fd.get('whatsapp_number') ?? '').trim(),
          preset,
          owner_name: String(fd.get('owner_name') ?? '').trim(),
          leadership_email: ownerEmail,
          owner_password: pwd,
          honeypot: String(fd.get('company_fax') ?? ''),
          turnstile_token: turnstileToken || String(fd.get('cf-turnstile-response') ?? ''),
        }),
      });

      const json = (await res.json()) as {
        ok: boolean;
        data?: {
          name: string;
          slug: string;
          websiteUrl: string;
          portalUrl: string;
          adminUrl: string;
        };
        error?: { message: string };
      };

      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Could not launch school workspace.');
      }

      form.reset();
      setTurnstileToken('');
      setTurnstileKey((k) => k + 1);
      setResult({ ...json.data, ownerEmail });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Onboarding failed.');
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <Card className="border-emerald-400/50 bg-emerald-50 p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-2xl bg-emerald-600 text-white grid place-items-center shrink-0">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div>
            <Badge variant="emerald">School Launched Successfully</Badge>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-slate-950 mt-2">
              {result.name} Is Now Live!
            </h2>
            <p className="text-sm text-slate-700 mt-1">
              A welcome email with your live URLs and setup guide has been sent to{' '}
              <strong>{result.ownerEmail}</strong>.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Link
            href={`/s/${result.slug}`}
            className="rounded-xl bg-slate-950 text-white p-4 space-y-2 hover:bg-slate-800 transition"
          >
            <Globe className="h-5 w-5 text-amber-300" />
            <div className="font-bold text-sm">Public School Website</div>
            <div className="text-xs text-slate-300 break-all">/s/{result.slug}</div>
          </Link>
          <Link
            href={`/s/${result.slug}/portal`}
            className="rounded-xl bg-white border border-slate-300 text-slate-900 p-4 space-y-2 hover:border-amber-500 transition"
          >
            <GraduationCap className="h-5 w-5 text-emerald-700" />
            <div className="font-bold text-sm">Parent &amp; Student Portal</div>
            <div className="text-xs text-slate-600 break-all">/s/{result.slug}/portal</div>
          </Link>
          <Link
            href="/admin"
            className="rounded-xl bg-amber-400 text-slate-950 p-4 space-y-2 hover:bg-amber-300 transition"
          >
            <LayoutDashboard className="h-5 w-5" />
            <div className="font-bold text-sm">Staff Admin Dashboard</div>
            <div className="text-xs text-slate-900">Sign in to customize logo, fees &amp; classes</div>
          </Link>
        </div>

        <p className="text-xs text-slate-600">
          Next steps inside <strong>Staff Admin → Control Panel</strong>: upload your school logo,
          official stamp &amp; signature, update termly tuition fees, add staff accounts, and publish
          your first daily notice.
        </p>
      </Card>
    );
  }

  return (
    <Card className="p-6 sm:p-8 space-y-6">
      <div className="space-y-1">
        <Badge variant="gold">90 Days (3 Months) Free • Full Feature Access</Badge>
        <h2 className="font-serif text-2xl sm:text-3xl font-bold text-slate-950">
          Launch Your School Website &amp; Digital Portal
        </h2>
        <p className="text-sm text-slate-600">
          Explore every single tool free for <strong>90 days</strong> (no card required). After your
          3-month trial, plans start at <strong>₦5,000/month</strong> and scale fairly with your
          students, teachers, campus locations, and Agentic AI credits.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <input type="text" name="company_fax" className="hidden" tabIndex={-1} autoComplete="off" />

        {/* Step 1: School Identity */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800">
            1. School Profile
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">School Name *</label>
              <input
                name="name"
                value={schoolName}
                onChange={(e) => {
                  const val = e.target.value;
                  setSchoolName(val);
                  if (!slugEdited) setSlug(slugify(val));
                }}
                placeholder="e.g., Royal Crest Montessori Academy"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Secondary / College Name (Optional)
              </label>
              <input
                name="secondary_name"
                placeholder="e.g., Royal Crest College"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">School Motto</label>
              <input
                name="motto"
                placeholder="e.g., Knowledge & Integrity"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Your School Web Address *</label>
              <div className="flex items-center rounded-lg border border-slate-300 overflow-hidden bg-white">
                <span className="bg-slate-100 px-3 py-2.5 text-xs text-slate-600 border-r border-slate-300 whitespace-nowrap">
                  https://{platformDomain}/s/
                </span>
                <input
                  name="slug"
                  value={slug}
                  onChange={(e) => {
                    setSlugEdited(true);
                    setSlug(slugify(e.target.value));
                  }}
                  placeholder="royal-crest"
                  className="flex-1 px-3 py-2.5 text-sm font-mono outline-none"
                  required
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Campus Address *</label>
              <input
                name="campus_address"
                placeholder="Street address, Town/City, State"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Official School Email *</label>
              <input
                type="email"
                name="contact_email"
                placeholder="info@yourschool.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">School Phone Number *</label>
              <input
                name="phone_primary"
                placeholder="08012345678"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                required
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">
                WhatsApp Number for Parents (Optional)
              </label>
              <input
                name="whatsapp_number"
                placeholder="Defaults to school phone if left blank"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Step 2: Campus Preset */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800">
            2. Choose Your School Structure
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreset(item.id)}
                className={`text-left rounded-xl border p-4 transition cursor-pointer ${
                  preset === item.id
                    ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-400/40'
                    : 'border-slate-200 bg-white hover:border-amber-300'
                }`}
              >
                <div className="font-bold text-sm text-slate-950">{item.title}</div>
                <p className="text-xs text-slate-600 mt-1">{item.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Step 3: Owner Account */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800">
            3. School Owner / Admin Login
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold mb-1">Owner / Principal Name *</label>
              <input
                name="owner_name"
                placeholder="e.g., Mrs. Adeola Ogunleye"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Owner Email Address *</label>
              <input
                type="email"
                name="leadership_email"
                placeholder="owner@yourschool.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Admin Password (min 8 chars) *</label>
              <input
                type="password"
                name="owner_password"
                minLength={8}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Confirm Password *</label>
              <input
                type="password"
                name="confirm_password"
                minLength={8}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                required
              />
            </div>
          </div>
        </div>

        <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileKey} />

        {errorMsg && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {errorMsg}
          </div>
        )}

        <Button type="submit" disabled={submitting} className="w-full py-3.5 text-sm font-bold">
          {submitting ? 'Provisioning Your School Workspace...' : 'Create & Launch My School'}
          {!submitting && <ArrowRight className="h-4 w-4 ml-1" />}
        </Button>
      </form>
    </Card>
  );
}
