'use client';
import { useState } from 'react';

/** Free AI listing writer for sellers (owner 17 Dec 2026). Uses only the seller's own facts; the result is a draft to edit. */
export function ListingWriter() {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle'); const [out, setOut] = useState('');
  return (
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setState('sending');
      const f = new FormData(e.currentTarget);
      const res = await fetch('/api/sellers/listing-draft', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        product: f.get('product'), notes: f.get('notes'), audience: String(f.get('audience') ?? '') || undefined }) });
      const d = await res.json().catch(() => null);
      if (res.ok && d?.draft) { setState('ok'); setOut(d.draft); } else { setState('err'); setOut(d?.message ?? 'Please check the form and try again.'); }
    }}>
      <h2 className="text-lg">AI listing writer</h2>
      <p className="text-sm text-ink-600">Paste the facts about one product. The AI writes a title, key points and a description using only your facts, and lists what buyers will still ask about.</p>
      <label className="label" htmlFor="lw-product">Product name</label>
      <input id="lw-product" name="product" required minLength={2} maxLength={200} className="input" placeholder="e.g. Handmade jade bonsai in ceramic pot" />
      <label className="label" htmlFor="lw-notes">Facts (size, material, what is included, care, delivery)</label>
      <textarea id="lw-notes" name="notes" required minLength={10} maxLength={2000} rows={5} className="input" />
      <label className="label" htmlFor="lw-aud">Who buys it? (optional)</label>
      <input id="lw-aud" name="audience" maxLength={200} className="input" placeholder="e.g. gift buyers, home office owners" />
      <button className="btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Writing…' : 'Write my listing'}</button>
      {state === 'ok' && <div className="rounded-lg bg-ink-50 p-3 text-sm"><p className="whitespace-pre-line">{out}</p><p className="mt-2 text-xs text-ink-500">AI draft from your facts only. Check every line before you use it.</p></div>}
      {state === 'err' && <p className="text-sm text-danger">{out}</p>}
    </form>
  );
}
