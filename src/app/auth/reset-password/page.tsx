'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const ALLOWED_TYPES = new Set<EmailOtpType>(['recovery', 'invite', 'magiclink']);

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [tokenHash, setTokenHash] = useState('');
  const [otpType, setOtpType] = useState<EmailOtpType>('recovery');
  const [errorMsg, setErrorMsg] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    const supabase = createSupabaseBrowserClient();

    async function init() {
      const search = new URLSearchParams(window.location.search);
      const tHash = search.get('token_hash') ?? '';
      const rawType = (search.get('type') ?? 'recovery') as EmailOtpType;
      if (tHash && ALLOWED_TYPES.has(rawType)) {
        // Keep the token unconsumed until form submit so email link scanners cannot invalidate it.
        if (active) {
          setTokenHash(tHash);
          setOtpType(rawType);
          setChecking(false);
        }
        return;
      }

      // Support legacy implicit hash fragments (#access_token=...&refresh_token=...)
      if (window.location.hash && window.location.hash.includes('access_token=')) {
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        if (accessToken && refreshToken) {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (!error && active) {
            setHasSession(true);
            setChecking(false);
            window.history.replaceState(null, '', window.location.pathname);
            return;
          }
        }
      }

      const { data } = await supabase.auth.getSession();
      if (!active) return;
      setHasSession(Boolean(data.session));
      setChecking(false);
    }

    void init();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (session) {
        setHasSession(true);
        setChecking(false);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();

      if (tokenHash && !hasSession) {
        const { error: otpError } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: otpType,
        });
        if (otpError) {
          throw new Error(
            'This reset link has expired or was already used. Please request a fresh link from Forgot Password.'
          );
        }
        setHasSession(true);
      }

      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw new Error(error.message);
      setDone(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setLoading(false);
    }
  }

  const canShowForm = hasSession || Boolean(tokenHash);

  return (
    <div className="min-h-screen bg-[#faf7f0] px-4 py-16 flex items-center justify-center">
      <Card className="w-full max-w-md space-y-5">
        <div>
          <Badge variant="gold">Account Security</Badge>
          <h1 className="font-serif text-3xl font-bold mt-2">Set New Password</h1>
          <p className="text-xs text-slate-600 mt-1">
            Create a strong password (minimum 8 characters) for your staff or super admin account.
          </p>
        </div>

        {done ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900">
              Your password has been updated successfully. You can now sign in to your dashboard.
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/admin"
                className="flex-1 rounded-lg bg-slate-950 px-4 py-2.5 text-center text-xs font-bold text-amber-300"
              >
                Go to Staff Admin
              </Link>
              <Link
                href="/super-admin"
                className="flex-1 rounded-lg border border-slate-300 px-4 py-2.5 text-center text-xs font-bold"
              >
                Go to Super Admin
              </Link>
            </div>
          </div>
        ) : checking ? (
          <p className="text-sm text-slate-500">Verifying recovery link...</p>
        ) : !canShowForm ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-xs text-amber-950">
              This password recovery link is missing or expired. Please request a fresh reset link
              using <strong>Forgot Password</strong> on the Sign In screen.
            </div>
            <div className="flex gap-2">
              <Link
                href="/admin"
                className="flex-1 rounded-lg bg-slate-950 px-4 py-2 text-center text-xs font-bold text-amber-300"
              >
                Staff Sign In
              </Link>
              <Link
                href="/super-admin"
                className="flex-1 rounded-lg border border-slate-300 px-4 py-2 text-center text-xs font-bold"
              >
                Super Admin Sign In
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1">New Password *</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                placeholder="Minimum 8 characters"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Confirm New Password *</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                minLength={8}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            {errorMsg && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                {errorMsg}
              </div>
            )}
            <Button type="submit" variant="dark" disabled={loading} className="w-full">
              {loading ? 'Updating Password...' : 'Save New Password'}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
