'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { TurnstileWidget } from '@/components/security/TurnstileWidget';

export function ContactClient({ schoolSlug }: { schoolSlug: string }) {
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileKey, setTurnstileKey] = useState(0);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setSending(true);
    setStatusMsg('');
    setErrorMsg('');

    const fd = new FormData(form);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_slug: schoolSlug,
          full_name: String(fd.get('full_name') ?? ''),
          email: String(fd.get('email') ?? ''),
          phone: String(fd.get('phone') ?? ''),
          subject: String(fd.get('subject') ?? ''),
          message: String(fd.get('message') ?? ''),
          honeypot: String(fd.get('company') ?? ''),
          turnstile_token: turnstileToken,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message || 'Unable to send message.');
      }
      setStatusMsg('Message received! A confirmation email has been sent to you and our school office will respond shortly.');
      form.reset();
      setTurnstileToken('');
      setTurnstileKey((k) => k + 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send.');
    } finally {
      setSending(false);
    }
  }

  return (
    <Card>
      <h2 className="font-serif text-2xl font-bold mb-4">Send an Inquiry</h2>
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        <input type="text" name="company" className="hidden" tabIndex={-1} autoComplete="off" />
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold mb-1">Full Name *</label>
          <input name="full_name" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Email *</label>
          <input type="email" name="email" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Phone</label>
          <input name="phone" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold mb-1">Subject *</label>
          <input name="subject" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold mb-1">Message *</label>
          <textarea name="message" rows={4} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
        </div>
        <div className="sm:col-span-2">
          <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileKey} />
        </div>
        {statusMsg && (
          <div className="sm:col-span-2 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="sm:col-span-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {errorMsg}
          </div>
        )}
        <div className="sm:col-span-2">
          <Button type="submit" disabled={sending}>
            {sending ? 'Sending...' : 'Send Message'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
