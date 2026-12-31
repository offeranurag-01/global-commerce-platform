'use client';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';

/** Daily purchasing opportunity newsletter sign-up. Its own list and consent; nothing is sent until the address confirms by email. */
export function OpportunityForm() {
  const q = useSearchParams();
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | 'err'>('idle'); const [msg, setMsg] = useState('');
  if (state === 'ok') return <p className="card" role="status">Check your inbox and click the link to confirm. We send nothing until you do.</p>;
  return (
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget); setState('busy');
      const source = (q.get('utm_source') ?? q.get('from') ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
      const res = await fetch('/api/opportunities/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: f.get('email'), consent: f.get('consent') === 'on', source }) }).catch(() => null);
      const d = await res?.json().catch(() => null);
      const ok = !!res?.ok && d?.status === 'confirmation_sent';
      setState(ok ? 'ok' : 'err');
      setMsg(ok ? '' : res?.ok ? 'We couldn’t send the confirmation email. Please try again later.' : d?.message ?? 'Couldn’t sign you up. Please try again.');
    }}>
      <label htmlFor="op-email" className="block text-sm font-medium">Your work email</label>
      <input id="op-email" name="email" type="email" required autoComplete="email" placeholder="you@company.com" className="input w-full" />
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="consent" required className="mt-1" />
        <span>Email me the BuySense purchasing opportunity newsletter, at most one email a day. I can stop at any time with one click.</span></label>
      <button className="btn-primary" disabled={state === 'busy'}>{state === 'busy' ? 'Sending…' : 'Sign up'}</button>
      {state === 'err' && <p className="text-sm text-danger" role="alert">{msg}</p>}
    </form>
  );
}
