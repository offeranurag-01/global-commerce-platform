'use client';
import { useState } from 'react';
import Link from 'next/link';

type Line = { item: string; quantity: number | null; unitPrice: number | null; currency: string | null; possibleSaving: number | null; rfqUrl: string;
  cheaper: { title: string; price: number; shipping: number | null; store: string | null; url: string }[] };
const MAX_PDF = 5 * 1024 * 1024;
const n = (v: number | null) => (v == null ? <span className="text-ink-400">not stated</span> : v.toLocaleString('en', { maximumFractionDigits: 2 }));

/**
 * "Are you overpaying?" (owner 22 Dec): paste or upload ONE quote or invoice. AI reads the lines; savings appear only where a
 * real, active catalogue offer is cheaper. Every line has one click to request quotes with the current price as the ceiling.
 */
export function OverpayingChecker() {
  const [text, setText] = useState(''); const [pdf, setPdf] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'err'>('idle'); const [msg, setMsg] = useState('');
  const [res, setRes] = useState<{ lines: Line[]; note: string } | null>(null);
  const readPdf = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_PDF) { setPdf('That file is over 5 MB.'); return; }
    setPdf('Reading PDF…');
    const r = await fetch('/api/rfq/extract-pdf', { method: 'POST', headers: { 'content-type': 'application/pdf' }, body: file }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    if (r?.ok && d?.text) { setText(d.text); setPdf(`Text from ${file.name}. Check it before you continue.`); }
    else setPdf(d?.message ?? 'We could not read that PDF. Please paste the text instead.');
  };
  return (
    <div className="space-y-4" id="check">
      <form className="card space-y-4" onSubmit={async (e) => {
        e.preventDefault(); setState('sending'); setRes(null);
        const m = document.cookie.match(/(?:^|; )market=([A-Z]{2})/);
        const r = await fetch('/api/rfq/overpaying', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, country: m?.[1] }) }).catch(() => null);
        const d = r ? await r.json().catch(() => null) : null;
        if (r?.ok) { setRes(d); setState('idle'); } else { setState('err'); setMsg(d?.message ?? 'Something went wrong. Please try again.'); }
      }}>
        <h2 className="text-lg">Are you overpaying? Check one quote or invoice</h2>
        <p className="text-sm text-ink-600">Paste a supplier quote or invoice, or upload it as a PDF. We read each line, show any cheaper offer we really have, and let you ask other suppliers to beat your price in one click. Free. Leave out bank details and passwords. Nothing is stored.</p>
        <label className="btn-ghost cursor-pointer">Upload PDF<input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => { void readPdf(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {pdf && <p className="text-sm text-ink-600" role="status">{pdf}</p>}
        <textarea aria-label="Text of the quote or invoice" required minLength={10} maxLength={6000} rows={6} value={text} onChange={(e) => setText(e.target.value)} className="input" placeholder="e.g. 500 x Corrugated boxes 40x30x30 cm @ USD 1.20 each; 20 x Pallet wrap rolls @ USD 18.50" />
        <button className="btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Checking…' : 'Check my prices'}</button>
        {state === 'err' && <p className="text-sm text-danger" role="alert">{msg}</p>}
      </form>
      {res && (
        <section className="card space-y-4" aria-live="polite">
          {res.lines.map((l) => (
            <div key={l.item} className="rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-base">{l.item}</h3>
                <p className="text-sm text-ink-600 tabular">{n(l.quantity)} × {n(l.unitPrice)} {l.currency ?? ''}</p>
              </div>
              {l.cheaper.length ? (
                <div className="mt-2 rounded-lg bg-teal-50 p-3 text-sm ring-1 ring-teal-700/15">
                  {l.possibleSaving != null && <p className="font-semibold text-teal-800">Possible saving: {l.possibleSaving.toLocaleString('en', { maximumFractionDigits: 2 })} {l.currency} (before shipping). Check it is the same specification.</p>}
                  <ul className="mt-1 space-y-1">{l.cheaper.map((o) => <li key={o.url}><a className="underline" href={o.url}>{o.title}</a>: {o.price} {l.currency}{o.store ? ` at ${o.store}` : ''}</li>)}</ul>
                </div>
              ) : <p className="mt-2 text-sm text-ink-600">No cheaper offer for this in our catalogue yet. Ask suppliers to beat your price instead.</p>}
              <Link href={l.rfqUrl} className="btn-ghost mt-3">Get quotes that beat this price</Link>
            </div>
          ))}
          <p className="text-xs text-ink-500">{res.note} AI reads the text and can make mistakes, so check the numbers against your document.</p>
        </section>
      )}
    </div>
  );
}
