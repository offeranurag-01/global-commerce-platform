'use client';
import { useState } from 'react';
import type { QuoteComparison } from '@gacp/core';

const fmt = (n: number | null, suffix = '') => (n == null ? <span className="text-ink-400">not stated</span> : <>{n.toLocaleString('en', { maximumFractionDigits: 2 })}{suffix}</>);

/** AI quotation analysis: AI reads the pasted quotes into numbers; plain arithmetic (shown in full) picks the best total offer. */
export function QuoteAnalyser() {
  const [quotes, setQuotes] = useState([{ label: '', text: '' }, { label: '', text: '' }]);
  const [state, setState] = useState<'idle' | 'sending' | 'err'>('idle'); const [msg, setMsg] = useState(''); const [res, setRes] = useState<QuoteComparison | null>(null);
  const set = (i: number, k: 'label' | 'text', v: string) => setQuotes((q) => q.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <div className="space-y-6">
      <form className="card space-y-4" onSubmit={async (e) => {
        e.preventDefault(); setState('sending'); setRes(null);
        const f = new FormData(e.currentTarget); const n = (k: string) => (f.get(k) ? Number(f.get(k)) : undefined);
        const r = await fetch('/api/rfq/analyse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
          quotes: quotes.filter((q) => q.text.trim()).map((q) => ({ label: q.label.trim() || undefined, text: q.text })), quantity: n('quantity'), neededWithinDays: n('days') }) });
        const d = await r.json().catch(() => null);
        if (r.ok) { setRes(d); setState('idle'); } else { setState('err'); setMsg(d?.message ?? 'Something went wrong. Please try again.'); }
      }}>
        <h2 className="text-lg">Paste 2 to 5 supplier quotes</h2>
        <p className="text-sm text-ink-600">Paste the text of each quote or email (copy it from the PDF). Do not paste passwords or bank details. File upload is in development.</p>
        {quotes.map((q, i) => (
          <fieldset key={i} className="space-y-2 rounded-xl border border-line bg-mist/50 p-4">
            <legend className="px-1 text-sm font-medium">Quote {i + 1}</legend>
            <input aria-label={`Supplier name for quote ${i + 1} (optional)`} placeholder="Supplier name (optional)" maxLength={120} value={q.label} onChange={(e) => set(i, 'label', e.target.value)} className="input" />
            <textarea aria-label={`Text of quote ${i + 1}`} required={i < 2} minLength={10} maxLength={6000} rows={5} value={q.text} onChange={(e) => set(i, 'text', e.target.value)} className="input" placeholder="e.g. 100 units at $38.50 each, shipping $120, GST 18%, delivery 10 days, 12-month warranty, 30 days net" />
          </fieldset>
        ))}
        <div className="flex flex-wrap gap-2">
          {quotes.length < 5 && <button type="button" className="btn-ghost" onClick={() => setQuotes((q) => [...q, { label: '', text: '' }])}>Add another quote</button>}
          {quotes.length > 2 && <button type="button" className="btn-ghost" onClick={() => setQuotes((q) => q.slice(0, -1))}>Remove last</button>}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div><label className="label" htmlFor="qa-qty">Quantity you need (optional, compares like for like)</label><input id="qa-qty" name="quantity" type="number" min={1} step={1} className="input" /></div>
          <div><label className="label" htmlFor="qa-days">Must arrive within (days, optional)</label><input id="qa-days" name="days" type="number" min={1} step={1} className="input" /></div>
        </div>
        <button className="btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Reading quotes…' : 'Compare quotes'}</button>
        {state === 'err' && <p className="text-sm text-danger" role="alert">{msg}</p>}
      </form>
      {res && (
        <section className="card p-0" aria-live="polite">
          <div className="border-b border-line p-5">
          <p className="eyebrow">Result</p>
          {(() => { const best = res.quotes.find((q) => q.index === res.bestIndex); return best ? (
            <div className="mt-2 flex flex-wrap items-end justify-between gap-4 rounded-xl bg-teal-50 p-4 ring-1 ring-teal-700/15">
              <div><p className="text-sm text-teal-800">Best commercial offer</p><p className="font-display text-2xl font-bold text-ink-900">{best.supplier}</p></div>
              <div className="text-right"><p className="text-sm text-ink-600">Total</p><p className="font-display text-2xl font-bold tabular">{fmt(best.total)} {best.currency ?? ''}</p>{best.perUnit != null && <p className="text-xs text-ink-500 tabular">{fmt(best.perUnit)} per unit</p>}</div>
            </div>) : <h2 className="mt-1 text-lg">No quote could be ranked</h2>; })()}
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-700">{res.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          {res.warnings.length > 0 && <ul className="mt-2 space-y-1 text-sm text-danger">{res.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
          </div>
          <div className="overflow-x-auto px-5">
            <table className="table-clean min-w-[900px] tabular">
              <thead><tr><th className="py-2 pr-3">Rank</th><th className="pr-3">Supplier</th><th className="pr-3">Unit price</th><th className="pr-3">Qty</th><th className="pr-3">Shipping</th><th className="pr-3">Tax</th><th className="pr-3">Other</th><th className="pr-3">Total</th><th className="pr-3">Per unit</th><th className="pr-3">Delivery</th><th className="pr-3">Warranty</th><th>Payment terms</th></tr></thead>
              <tbody>
                {[...res.quotes].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)).map((q) => (
                  <tr key={q.index} className={q.index === res.bestIndex ? 'bg-teal-50/70 font-semibold' : ''}>
                    <td className="py-2 pr-3">{q.rank ?? '–'}{q.index === res.bestIndex ? ' ★' : ''}</td><td className="pr-3">{q.supplier}</td>
                    <td className="pr-3">{fmt(q.unitPrice)} {q.currency ?? ''}</td><td className="pr-3">{fmt(q.quantity)}</td><td className="pr-3">{fmt(q.shipping)}</td><td className="pr-3">{fmt(q.tax)}</td><td className="pr-3">{fmt(q.otherFees)}</td>
                    <td className="pr-3">{fmt(q.total)}</td><td className="pr-3">{fmt(q.perUnit)}</td><td className="pr-3">{fmt(q.deliveryDays, ' days')}{q.meetsDeadline === false ? ' (late)' : ''}</td><td className="pr-3">{fmt(q.warrantyMonths, ' months')}</td><td>{q.paymentTerms ?? <span className="text-ink-400">not stated</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="p-5 pt-3 text-xs text-ink-500">Total = unit price × quantity + shipping + tax + other charges. A line marked “not stated” counts as 0: ask the supplier before you decide. AI reads the quotes and can make mistakes, so check the numbers against the originals. We do not convert currencies.</p>
        </section>
      )}
    </div>
  );
}
