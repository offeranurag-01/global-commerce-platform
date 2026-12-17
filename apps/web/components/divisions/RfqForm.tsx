'use client';
import { useState } from 'react';

const CURRENCIES = ['USD', 'INR', 'GBP', 'EUR', 'CAD', 'AUD', 'SGD', 'AED'];

/** BuySense RFQ: post a request for quotation. Agents match it against the catalogue; the team may invite suppliers to quote. */
export function RfqForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle'); const [msg, setMsg] = useState('');
  return (
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setState('sending');
      const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '').trim() || undefined;
      const res = await fetch('/api/rfq', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        email: s('email'), company: s('company'), product: s('product'), details: s('details'), quantity: Number(f.get('quantity')),
        maxUnitPrice: Number(f.get('maxUnitPrice')), currency: s('currency'), neededBy: s('neededBy'), country: s('country')?.toUpperCase(), website: s('website') }) });
      const d = await res.json().catch(() => null);
      if (res.ok) { setState('ok'); setMsg(d?.status === 'confirmation_sent' ? 'Check your inbox and confirm the request. Then our agents start looking.' : 'Saved, but the confirmation email could not be sent right now. Please try again later.'); (e.target as HTMLFormElement).reset(); }
      else { setState('err'); setMsg(d?.message ?? 'Please check the form and try again.'); }
    }}>
      <h2 className="text-lg">Post a request for quotation</h2>
      <label className="label" htmlFor="rfq-product">What do you need?</label>
      <input id="rfq-product" name="product" required minLength={3} maxLength={300} className="input" placeholder="e.g. ergonomic office chair with lumbar support" />
      <label className="label" htmlFor="rfq-details">Specifications, brand preferences, delivery address city (optional)</label>
      <textarea id="rfq-details" name="details" maxLength={3000} rows={3} className="input" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div><label className="label" htmlFor="rfq-qty">Quantity</label><input id="rfq-qty" name="quantity" type="number" min={1} step={1} required className="input" /></div>
        <div><label className="label" htmlFor="rfq-max">Max price per unit</label><input id="rfq-max" name="maxUnitPrice" type="number" min={0.01} step="any" required className="input" /></div>
        <div><label className="label" htmlFor="rfq-cur">Currency</label><select id="rfq-cur" name="currency" defaultValue="USD" className="input">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div><label className="label" htmlFor="rfq-by">Needed by (optional)</label><input id="rfq-by" name="neededBy" type="date" className="input" /></div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div><label className="label" htmlFor="rfq-country">Deliver to country code (optional)</label><input id="rfq-country" name="country" maxLength={2} pattern="[A-Za-z]{2}" placeholder="US" className="input" /></div>
        <div><label className="label" htmlFor="rfq-company">Company (optional)</label><input id="rfq-company" name="company" maxLength={200} className="input" /></div>
      </div>
      <label className="label" htmlFor="rfq-email">Email</label>
      <input id="rfq-email" name="email" type="email" required maxLength={254} className="input" />
      <div aria-hidden="true" className="hidden"><label htmlFor="rfq-web">Leave empty</label><input id="rfq-web" name="website" tabIndex={-1} autoComplete="off" /></div>
      <button className="btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Post request'}</button>
      <p className="text-xs text-ink-500">Free for buyers. We email at most once a day for 30 days, only with real matches. We never buy or accept a quote for you.</p>
      {state === 'ok' && <p className="text-sm text-success" role="status">{msg}</p>}
      {state === 'err' && <p className="text-sm text-danger" role="alert">{msg}</p>}
    </form>
  );
}
