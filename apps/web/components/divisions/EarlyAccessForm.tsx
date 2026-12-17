'use client';
import { useState } from 'react';

/** Early access list for features that are not built yet. Stored only: nothing is charged and no date is promised. */
export function EarlyAccessForm({ division, features, title }: { division: string; features: { key: string; name: string }[]; title: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle'); const [msg, setMsg] = useState('');
  return (
    <form id="early-access" className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setState('sending');
      const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '').trim() || undefined;
      const res = await fetch('/api/divisions/early-access', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        division, feature: s('feature') ?? 'general', email: s('email'), company: s('company'), note: s('note'), website: s('website') }) });
      if (res.ok) { setState('ok'); (e.target as HTMLFormElement).reset(); } else { setState('err'); setMsg((await res.json().catch(() => null))?.message ?? 'Please check the form and try again.'); }
    }}>
      <h2 className="text-lg">{title}</h2>
      <p className="text-sm text-ink-600">Join the list and we will email you when it opens. Free, no payment details, unsubscribe any time. Real sign-ups decide what we build first.</p>
      {features.length > 0 && (<>
        <label className="label" htmlFor={`ea-feature-${division}`}>Which feature?</label>
        <select id={`ea-feature-${division}`} name="feature" className="input" defaultValue={features[0]!.key}>
          {features.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
          <option value="general">Everything in this division</option>
        </select>
      </>)}
      <label className="label" htmlFor={`ea-email-${division}`}>Email</label>
      <input id={`ea-email-${division}`} name="email" type="email" required maxLength={254} className="input" />
      <label className="label" htmlFor={`ea-company-${division}`}>Company (optional)</label>
      <input id={`ea-company-${division}`} name="company" maxLength={200} className="input" />
      <label className="label" htmlFor={`ea-note-${division}`}>What would you use it for? (optional)</label>
      <textarea id={`ea-note-${division}`} name="note" maxLength={1000} rows={2} className="input" />
      <div aria-hidden="true" className="hidden"><label htmlFor={`ea-web-${division}`}>Leave empty</label><input id={`ea-web-${division}`} name="website" tabIndex={-1} autoComplete="off" /></div>
      <button className="btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Join early access'}</button>
      {state === 'ok' && <p className="text-sm text-success" role="status">You are on the list. We will email you when it opens.</p>}
      {state === 'err' && <p className="text-sm text-danger" role="alert">{msg}</p>}
    </form>
  );
}
