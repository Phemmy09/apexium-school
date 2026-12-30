'use client';

import { useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export interface SchoolOption {
  id: string;
  name: string;
  slug: string;
}

export function StaffLoginCard({
  localPreviewAvailable = false,
  allowStaffSignup = false,
  schools = [],
  title = 'Staff Sign In',
}: {
  localPreviewAvailable?: boolean;
  allowStaffSignup?: boolean;
  schools?: SchoolOption[];
  title?: string;
}) {
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        throw new Error(error.message);
      }
      const nextRaw = new URLSearchParams(window.location.search).get('next') ?? '';
      if (nextRaw.startsWith('/') && !nextRaw.startsWith('//')) {
        window.location.assign(nextRaw);
      } else {
        window.location.reload();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
      setLoading(false);
    }
  }

  async function handleSignup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    const form = e.currentTarget;
    const fd = new FormData(form);
    const pwd = String(fd.get('password') ?? '');
    const confirm = String(fd.get('confirm_password') ?? '');
    if (pwd !== confirm) {
      setErrorMsg('Passwords do not match.');
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/auth/staff-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_id: String(fd.get('school_id') ?? ''),
          full_name: String(fd.get('full_name') ?? ''),
          email: String(fd.get('email') ?? ''),
          phone: String(fd.get('phone') ?? ''),
          date_of_birth: String(fd.get('date_of_birth') ?? ''),
          role_title: String(fd.get('role_title') ?? ''),
          requested_role: String(fd.get('requested_role') ?? 'editor'),
          password: pwd,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { status: string; school_name: string };
        error?: { message: string };
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message || 'Unable to create account.');
      }
      form.reset();
      setSuccessMsg(
        `Account created for ${json.data?.school_name || 'your school'}! Your account is now pending Super Admin approval. You can sign in once approved.`
      );
      setMode('login');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to register.');
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message || 'Unable to send reset email.');
      }
      setSuccessMsg(
        'If an account matches that email, a branded password reset link has been sent from noreply@apexium.com.ng. Check your inbox and spam folder.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLocalPreviewLogin() {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/local-login', { method: 'POST' });
      if (!res.ok) throw new Error('Local preview login is disabled.');
      window.location.reload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Preview login failed.');
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4 max-w-md mx-auto">
      {localPreviewAvailable && (
        <Card className="border-amber-400 bg-amber-50/80 space-y-3">
          <div className="flex items-center justify-between">
            <Badge variant="gold">Local Preview Mode Active</Badge>
            <span className="text-xs font-medium text-amber-900">Golden Triumphant</span>
          </div>
          <p className="text-xs text-slate-700">
            Enter the full interactive School Portal, Results, CBT, e-Learning, Attendance, Bursary &amp; Control Panel in Local Preview Mode.
          </p>
          <Button type="button" onClick={handleLocalPreviewLogin} disabled={loading} className="w-full">
            {loading ? 'Opening Workspace...' : 'Enter Local Preview Admin (Golden Triumphant) →'}
          </Button>
        </Card>
      )}

      <Card className="space-y-5">
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => { setMode('login'); setErrorMsg(''); }}
            className={`flex-1 rounded-lg py-2 px-2 cursor-pointer transition ${mode === 'login' ? 'bg-slate-950 text-amber-300' : 'text-slate-600'}`}
          >
            Sign In
          </button>
          {allowStaffSignup && (
            <button
              type="button"
              onClick={() => { setMode('signup'); setErrorMsg(''); setSuccessMsg(''); }}
              className={`flex-1 rounded-lg py-2 px-2 cursor-pointer transition ${mode === 'signup' ? 'bg-slate-950 text-amber-300' : 'text-slate-600'}`}
            >
              Create Account
            </button>
          )}
          <button
            type="button"
            onClick={() => { setMode('forgot'); setErrorMsg(''); setSuccessMsg(''); }}
            className={`flex-1 rounded-lg py-2 px-2 cursor-pointer transition ${mode === 'forgot' ? 'bg-slate-950 text-amber-300' : 'text-slate-600'}`}
          >
            Forgot Password
          </button>
        </div>

        {successMsg && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
            {successMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <h2 className="font-serif text-2xl font-bold">{title}</h2>
              <p className="text-xs text-slate-600 mt-1">
                Sign in with your approved email and password.
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold">Password</label>
                <button
                  type="button"
                  onClick={() => { setMode('forgot'); setErrorMsg(''); setSuccessMsg(''); }}
                  className="text-[11px] font-semibold text-amber-800 hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <Button type="submit" variant="dark" disabled={loading} className="w-full">
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>
        )}

        {mode === 'signup' && allowStaffSignup && (
          <form onSubmit={handleSignup} className="space-y-3">
            <div>
              <h2 className="font-serif text-2xl font-bold">Create Staff Account</h2>
              <p className="text-xs text-slate-600 mt-1">
                New accounts start as <strong>Pending Approval</strong> until approved by the Super Admin.
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Select School *</label>
              <select
                name="school_id"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              >
                {schools.length === 0 ? (
                  <option value="">No active schools yet</option>
                ) : (
                  schools.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))
                )}
              </select>
            </div>
            <input name="full_name" placeholder="Full Name *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            <input type="email" name="email" placeholder="Email Address *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            <input name="phone" placeholder="Phone Number (080...)" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Date of Birth (for school birthday wishes)
              </label>
              <input type="date" name="date_of_birth" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input name="role_title" defaultValue="Teacher" placeholder="Position (e.g. Teacher)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <select name="requested_role" defaultValue="editor" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="editor">Teacher / Editor</option>
                <option value="bursar">Bursar / Accounts</option>
                <option value="owner">Admin / Total Access</option>
              </select>
            </div>
            <input type="password" name="password" minLength={8} placeholder="Password (min 8 chars) *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            <input type="password" name="confirm_password" minLength={8} placeholder="Confirm Password *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            <Button type="submit" disabled={loading || schools.length === 0} className="w-full">
              {loading ? 'Creating Account...' : 'Request Staff Account'}
            </Button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgot} className="space-y-4">
            <div>
              <h2 className="font-serif text-2xl font-bold">Reset Password</h2>
              <p className="text-xs text-slate-600 mt-1">
                Works for Staff, School Owners, and Super Admins. Enter your email to receive a secure reset link.
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Registered Email *</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@school.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <Button type="submit" variant="dark" disabled={loading} className="w-full">
              {loading ? 'Sending Reset Link...' : 'Send Password Reset Link'}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
