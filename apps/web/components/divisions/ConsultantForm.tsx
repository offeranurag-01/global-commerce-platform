'use client';
import { useState } from 'react';
import { SERVED_COUNTRIES, CONSULTANT_TERMS } from '@gacp/core';
import { Icon } from '@/components/ui/Icon';
import { utmFromUrl } from '@/lib/utm';
import { FormDraft } from '@/lib/form-draft';
import { formFetch } from '@/lib/form-errors';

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
      const res = await formFetch('/api/consultants', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        name: s('name'), company: s('company'), email: s('email'), country: s('country'), website: s('site'), speciality: s('speciality'),
        acceptTerms: f.get('accept') === 'on', termsVersion: CONSULTANT_TERMS.version, hp: s('hp'), ...utmFromUrl() }) });
      const d = await res.json().catch(() => null);
      if (res.ok) { setCode(d?.code ?? null); setState('ok'); } else { setState('err'); setMsg(d?.message ?? 'Please check the form and try again.'); }
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="c-name">Your name</label><input id="c-name" name="name" required minLength={2} maxLength={120} className="input" /></div>
        <div><label className="label" htmlFor="c-company">Company (optional)</label><input id="c-company" name="company" maxLength={200} className="input" /></div>
        <div><label className="label" htmlFor="c-email">Business email</label><input id="c-email" name="email" type="email" required className="input" /></div>
        <div><label className="label" htmlFor="c-country">Country</label>
          <select id="c-country" name="country" className="input" defaultValue=""><option value="">Choose…</option>{SERVED_COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="c-site">Website or LinkedIn (optional)</label><input id="c-site" name="site" type="url" placeholder="https://" className="input" /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="c-spec">What do your clients buy or import? (optional)</label><textarea id="c-spec" name="speciality" maxLength={500} rows={3} className="input" /></div>
      </div>
      <input name="hp" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="accept" required className="mt-1" />I accept the <a href="#terms" className="underline">consultant terms</a> (version {CONSULTANT_TERMS.version}).</label>
      <button className="btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Joining…' : 'Join free'}</button>
      {state === 'err' && <p role="alert" className="text-sm text-red-700">{msg}</p>}
      <FormDraft id="consultant" />
    </form>
  );
}

/** Owner 21 Dec: a consultant can send a client's requirement as plain text, without a formal RFQ (POST /api/consultants/requirement). */
export function ConsultantRequirementForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle'); const [msg, setMsg] = useState('');
  if (state === 'ok') return (
    <div className="card" role="status">
      <h2 className="flex items-center gap-2 text-xl"><Icon name="checkCircle" className="text-teal-700" />Requirement received</h2>
      <p className="mt-2">We've emailed you a copy. We start searching right away and send what we've found within 24-48 hours; quotes follow as suppliers reply. We'll write if we need more details.</p>
      <button className="btn-ghost mt-3" onClick={() => setState('idle')}>Send another</button>
    </div>
  );
  return (
    <form id="requirement" className="card space-y-4 p-6" onSubmit={async (e) => {
      e.preventDefault(); setState('sending');
      const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '').trim() || undefined;
      const res = await formFetch('/api/consultants/requirement', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        code: s('code'), client: s('client'), country: s('country'), requirement: s('requirement'), hp: s('hp') }) });
      const d = await res.json().catch(() => null);
      if (res.ok) setState('ok'); else { setState('err'); setMsg(d?.message ?? 'Please check the form and try again.'); }
    }}>
      <div>
        <h2 className="text-lg">No RFQ? Just send the requirement</h2>
        <p className="text-sm text-ink-600">Describe what your client needs in your own words: any product or service, any detail you have. No quantity or price needed.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="r-code">Your consultant code</label><input id="r-code" name="code" required pattern="[A-Za-z0-9]{6,12}" className="input font-mono uppercase" /></div>
        <div><label className="label" htmlFor="r-client">Client name (optional)</label><input id="r-client" name="client" maxLength={200} className="input" /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="r-country">Deliver to (optional)</label>
          <select id="r-country" name="country" className="input" defaultValue=""><option value="">Choose…</option>{SERVED_COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="r-req">Requirement</label><textarea id="r-req" name="requirement" required minLength={10} maxLength={5000} rows={5} className="input" placeholder="e.g. 2 containers of moringa powder, organic certified, for a food brand in Dubai; samples first" /></div>
      </div>
      <input name="hp" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <button className="btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send requirement'}</button>
      {state === 'err' && <p role="alert" className="text-sm text-red-700">{msg}</p>}
      <FormDraft id="consultant-requirement" />
    </form>
  );
}
