'use client';
import { useState } from 'react';

/** Weekly picks sign-up (A36). Double opt-in: nothing is sent until the address confirms by email. */
export function NewsletterForm() {
  const [state, setState] = useState<'idle' | 'ok' | 'err'>('idle'); const [msg, setMsg] = useState('');
  return (
    <form className="mt-4 space-y-2" onSubmit={async (e) => {
      e.preventDefault();
      const email = new FormData(e.currentTarget).get('email');
      const res = await fetch('/api/newsletter', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) }).catch(() => null);
      const d = await res?.json().catch(() => null);
      setState(res?.ok ? 'ok' : 'err'); setMsg(res?.ok ? '' : d?.message ?? 'Couldn’t sign you up. Please check the address.');
    }}>
      <label htmlFor="nl-email" className="block text-white text-sm">Weekly picks by email</label>
      <div className="flex gap-2"><input id="nl-email" name="email" type="email" required placeholder="you@example.com" className="input min-w-0 flex-1 text-ink-900" /><button className="btn-primary">Sign up</button></div>
      {state === 'ok' ? <p className="text-xs text-teal-200" role="status">Check your inbox and click the link to confirm.</p>
        : state === 'err' ? <p className="text-xs text-red-200" role="alert">{msg}</p>
        : <p className="text-xs text-ink-300">One email a week. Unsubscribe with one click.</p>}
    </form>
  );
}
