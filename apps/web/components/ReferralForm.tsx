'use client';
import { useState } from 'react';

/** Emails the visitor their referral link (never shown on screen, so a code belongs to the mailbox owner). */
export function ReferralForm() {
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | 'err'>('idle'); const [msg, setMsg] = useState('');
  return (
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setState('busy');
      const email = new FormData(e.currentTarget).get('email');
      const res = await fetch('/api/referrals/link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) }).catch(() => null);
      const d = await res?.json().catch(() => null);
      const ok = res?.ok && d?.status === 'sent';
      setState(ok ? 'ok' : 'err'); setMsg(ok ? '' : d?.message ?? 'We couldn’t send the link. Please try again later.');
    }}>
      <label className="label" htmlFor="ref-email">Your email</label>
      <input id="ref-email" name="email" type="email" required className="input" placeholder="you@example.com" />
      <button className="btn-primary" disabled={state === 'busy'}>{state === 'busy' ? 'Sending…' : 'Email me my referral link'}</button>
      {state === 'ok' && <p className="text-sm text-teal-700" role="status">Check your inbox: your personal link is on its way.</p>}
      {state === 'err' && <p className="text-sm text-danger" role="alert">{msg}</p>}
    </form>
  );
}
