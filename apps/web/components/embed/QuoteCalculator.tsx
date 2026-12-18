'use client';
import { useState } from 'react';
import { compareLandedCosts, type QuoteInput } from '@gacp/core';

const blank = (i: number): QuoteInput & { label: string } => ({ label: `Supplier ${String.fromCharCode(65 + i)}`, unitPrice: 0, quantity: 100, shipping: 0, dutyPercent: 0, taxPercent: 0, otherFees: 0 });
const FIELDS: [keyof QuoteInput, string][] = [['unitPrice', 'Unit price'], ['quantity', 'Quantity'], ['shipping', 'Freight / shipping'], ['dutyPercent', 'Import duty %'], ['taxPercent', 'Tax / VAT / GST %'], ['otherFees', 'Other fees'], ['leadTimeDays', 'Lead time (days)']];

/** Supplier quotation calculator: landed cost = goods + freight + duty + tax + fees, compared per unit. No data leaves the browser. */
export function QuoteCalculator({ currency = 'USD' }: { currency?: string }) {
  const [quotes, setQuotes] = useState([blank(0), blank(1)]);
  const rows = compareLandedCosts(quotes);
  const fmt = (n: number) => { try { return new Intl.NumberFormat('en', { style: 'currency', currency }).format(n); } catch { return `${currency} ${n.toFixed(2)}`; } };
  const set = (i: number, k: keyof QuoteInput, v: string) => setQuotes((q) => q.map((x, j) => (j === i ? { ...x, [k]: k === 'label' ? v : v === '' ? undefined : Number(v) } : x)));
  return (
    <div>
      <p className="font-semibold text-ink-900">Supplier quotation calculator</p>
      <p className="text-xs text-ink-600">Enter each quote. We add freight, duty, tax and fees and compare the landed cost per unit ({currency}).</p>
      <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[360px] text-xs">
        <thead><tr><th className="py-1 text-left font-medium text-ink-500"><span className="sr-only">Field</span></th>{quotes.map((q, i) => <th key={i} className="py-1 pr-1"><input aria-label={`Name of quote ${i + 1}`} value={q.label} onChange={(e) => set(i, 'label', e.target.value)} className="input !px-2 !py-1 text-xs" maxLength={60} /></th>)}</tr></thead>
        <tbody>{FIELDS.map(([k, l]) => <tr key={k}><th className="py-0.5 pr-2 text-left font-medium text-ink-600">{l}</th>{quotes.map((q, i) => <td key={i} className="py-0.5 pr-1"><input aria-label={`${l}, ${q.label}`} type="number" min={0} step="any" value={(q[k] as number | undefined) ?? ''} onChange={(e) => set(i, k, e.target.value)} className="input !px-2 !py-1 text-xs tabular" /></td>)}</tr>)}</tbody>
      </table></div>
      <div className="mt-2 flex gap-2">
        {quotes.length < 4 && <button type="button" className="btn-ghost !px-3 !py-1 text-xs" onClick={() => setQuotes((q) => [...q, blank(q.length)])}>Add quote</button>}
        {quotes.length > 2 && <button type="button" className="btn-ghost !px-3 !py-1 text-xs" onClick={() => setQuotes((q) => q.slice(0, -1))}>Remove last</button>}
      </div>
      {rows.length > 0 && (
        <table className="mt-3 w-full text-xs" aria-live="polite">
          <thead><tr className="text-left text-ink-500"><th className="py-1 font-medium">Quote</th><th className="py-1 font-medium">Landed total</th><th className="py-1 font-medium">Per unit</th><th className="py-1 font-medium">Lead time</th></tr></thead>
          <tbody>{rows.map((r, idx) => <tr key={`${r.label}-${idx}`} className={`border-t border-line ${r.cheapest ? 'bg-teal-50' : ''}`}><td className="py-1.5 font-medium">{r.label}{r.cheapest && rows.length > 1 ? ' · cheapest' : ''}</td><td className="py-1.5 tabular">{fmt(r.total)}</td><td className="py-1.5 tabular font-semibold">{fmt(r.perUnit)}</td><td className="py-1.5">{r.leadTimeDays != null ? `${r.leadTimeDays} d` : '—'}</td></tr>)}</tbody>
        </table>
      )}
      {rows.some((r) => r.saving > 0) && <p className="mt-2 text-xs text-ink-700">Cheapest saves {fmt(rows.find((r) => r.saving > 0)!.saving)} per unit against the dearest quote. Check quality, terms and lead time before choosing.</p>}
      <a href="/rfq/new" className="mt-2 inline-block text-xs font-semibold text-teal-700 underline">Need quotes? Request them free on BuySense</a>
    </div>
  );
}
