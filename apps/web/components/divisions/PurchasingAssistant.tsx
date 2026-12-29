'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MISSING_LABEL, type MissingField, type PurchaseBrief } from '@gacp/core';
import { Icon } from '@/components/ui/Icon';
import { formFetch, formErrorMessage } from '@/lib/form-errors';
import { countStep, marketCountry } from '@/lib/funnel';
import { RfqForm } from './RfqForm';

type Reading = PurchaseBrief & { missing: MissingField[]; readBy: 'ai' | 'rules' };
const EXAMPLES = ['200 stackable chairs for a school in Nairobi, delivered by 15 March', '5,000 printed cotton bags with our logo, to the United Kingdom', '2 tonnes of basmati rice every month, delivered to Dubai', 'Daily cleaning services for our office in Mumbai, from 1 February'];
const listText = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`);

/** The buyer's own words always travel with the request, so nothing is lost when a detail has no field of its own. */
export function briefDetails(b: PurchaseBrief, said: string): string {
  return [...b.specs, b.city ? `Delivery city: ${b.city}` : null, `In the buyer's words: ${said.trim()}`].filter(Boolean).join('\n').slice(0, 2400);
}

/** Free purchasing assistant (owner 25 Dec 2026): one message in, a checked request form out. Sending is always the buyer's click. */
export function PurchasingAssistant({ initial = '' }: { initial?: string }) {
  const [text, setText] = useState(initial); const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [r, setR] = useState<Reading | null>(null);
  const read = useCallback(async (t: string) => {
    if (t.trim().length < 5) { setErr('Please describe what you need in a sentence or two.'); return; }
    setBusy(true); setErr('');
    try {
      const res = await formFetch('/api/rfq/assist', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: t.trim() }) });
      const d = await res.json().catch(() => null);
      if (res.ok) { setSaid(t); setR(d as Reading); countStep('assist_read', (d as Reading).country ?? marketCountry()); } else setErr(formErrorMessage(res.status, d));
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }, []);
  const ran = useRef(false);
  useEffect(() => { if (initial && !ran.current) { ran.current = true; void read(initial); } }, [initial, read]);

  if (r) return (
    <div className="space-y-4">
      <div className="flex justify-end"><p className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-ink-900 px-4 py-3 text-white">{said}</p></div>
      <div className="flex gap-3" role="status">
        <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-700 text-white"><Icon name="sparkle" size={18} /></span>
        <div className="rounded-2xl rounded-tl-md border border-line bg-white p-4 shadow-card">
          <p className="text-ink-900">I’ve written your request below. {r.missing.length ? <>Still missing: <strong>{listText(r.missing.map((m) => MISSING_LABEL[m]))}</strong>.</> : 'It has everything a supplier needs to start.'} Please check it, then send it.</p>
          <button type="button" className="mt-2 text-sm underline" onClick={() => setR(null)}>Change what I wrote</button>
        </div>
      </div>
      <RfqForm key={said} brief={r} defaultProduct={r.product} defaultDetails={briefDetails(r, said)} />
    </div>
  );
  return (
    <form className="card space-y-4 p-6" onSubmit={(e) => { e.preventDefault(); void read(text); }}>
      <label className="label text-base" htmlFor="pa-text">What does your business need?</label>
      <textarea id="pa-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={3000} rows={5} required className="input text-base" placeholder="Product or service, how many, where to deliver, by when, and anything a supplier should know" />
      <ul className="flex flex-wrap gap-2">{EXAMPLES.map((x) => <li key={x}><button type="button" className="chip text-left" onClick={() => setText(x)}>{x}</button></li>)}</ul>
      <button className="btn-primary btn-lg w-full" disabled={busy}>{busy ? 'Reading your request…' : 'Write my request'}</button>
      {err && <p className="text-sm text-danger" role="alert">{err}</p>}
      <p className="text-center text-xs text-ink-500">Free. AI may read this text to fill in the form; please leave out passwords and personal details. Nothing is sent to us as a request until you press send.</p>
    </form>
  );
}
