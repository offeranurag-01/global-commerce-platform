'use client';
import { useState } from 'react';
import { WORLD_COUNTRIES, CONSULTANT_TERMS } from '@gacp/core';
import { Icon } from '@/components/ui/Icon';

/** Free sign-up for the sales and import consultant programme (POST /api/consultants). The code arrives by email too. */
export function ConsultantForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle'); const [msg, setMsg] = useState(''); const [code, setCode] = useState<string | null>(null);
  if (state === 'ok') return (
    <div className="card" role="status">
      <h2 className="flex items-center gap-2 text-xl"><Icon name="checkCircle" className="text-teal-700" />You're in</h2>
      {code ? <>
        <p className="mt-2">Your consultant code is <strong className="font-mono text-lg">{code}</strong>. We've emailed it to you too.</p>
        <p className="mt-2 text-sm text-ink-600">Send client requests with this link: <a className="underline" href={`/rfq/new?ref=${code}`}>buysense.online/rfq/new?ref={code}</a></p>
      </> : <p className="mt-2">This email is already registered. Your code is in the welcome email we sent you; reply to it if you can't find it.</p>}
    </div>
  );
  return (
    <form className="card space-y-4 p-6" onSubmit={async (e) => {
      e.preventDefault(); setState('sending');
      const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '').trim() || undefined;
      const res = await fetch('/api/consultants', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        name: s('name'), company: s('company'), email: s('email'), country: s('country'), website: s('site'), speciality: s('speciality'),
        acceptTerms: f.get('accept') === 'on', termsVersion: CONSULTANT_TERMS.version, hp: s('hp') }) });
      const d = await res.json().catch(() => null);
      if (res.ok) { setCode(d?.code ?? null); setState('ok'); } else { setState('err'); setMsg(d?.message ?? 'Please check the form and try again.'); }
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="c-name">Your name</label><input id="c-name" name="name" required minLength={2} maxLength={120} className="input" /></div>
        <div><label className="label" htmlFor="c-company">Company (optional)</label><input id="c-company" name="company" maxLength={200} className="input" /></div>
        <div><label className="label" htmlFor="c-email">Business email</label><input id="c-email" name="email" type="email" required className="input" /></div>
        <div><label className="label" htmlFor="c-country">Country</label>
          <select id="c-country" name="country" className="input" defaultValue=""><option value="">Choose…</option>{WORLD_COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="c-site">Website or LinkedIn (optional)</label><input id="c-site" name="site" type="url" placeholder="https://" className="input" /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="c-spec">What do your clients buy or import? (optional)</label><textarea id="c-spec" name="speciality" maxLength={500} rows={3} className="input" /></div>
      </div>
      <input name="hp" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="accept" required className="mt-1" />I accept the <a href="#terms" className="underline">consultant terms</a> (version {CONSULTANT_TERMS.version}).</label>
      <button className="btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Joining…' : 'Join free'}</button>
      {state === 'err' && <p role="alert" className="text-sm text-red-700">{msg}</p>}
    </form>
  );
}
