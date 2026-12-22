'use client';

import { useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export function StaffLoginCard({ localPreviewAvailable = false }: { localPreviewAvailable?: boolean }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        throw new Error(error.message);
      }
      window.location.reload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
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
            Supabase is not connected yet, so you can enter the full interactive **School Portal, Results, CBT, e-Learning, Attendance, Bursary &amp; Control Panel** immediately in Local Preview Mode.
          </p>
          <Button type="button" onClick={handleLocalPreviewLogin} disabled={loading} className="w-full">
            {loading ? 'Opening Workspace...' : 'Enter Local Preview Admin (Golden Triumphant) →'}
          </Button>
        </Card>
      )}

      <Card>
        <h2 className="font-serif text-2xl font-bold mb-1">Staff Sign In (Supabase Auth)</h2>
        <p className="text-xs text-slate-600 mb-5">
          Staff accounts are created by owner invitation only. Your school scope is strictly derived from your membership record.
        </p>
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Staff Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
            {loading ? 'Signing in...' : 'Sign In with Supabase'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
