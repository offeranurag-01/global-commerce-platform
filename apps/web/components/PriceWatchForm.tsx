'use client';
import { useState } from 'react';

const CURRENCIES = ['USD', 'INR', 'GBP', 'EUR', 'CAD', 'AUD', 'SGD', 'AED'];
const COUNTRIES: [string, string][] = [['US', 'United States'], ['IN', 'India'], ['GB', 'United Kingdom'], ['CA', 'Canada'], ['AU', 'Australia'], ['SG', 'Singapore'], ['AE', 'United Arab Emirates'], ['DE', 'Germany'], ['FR', 'France'], ['NZ', 'New Zealand']];

/**
 * BuySense Price Watch (owner 18 Dec 2026): product, maximum price, preferred brand and delivery country. A40 checks the
 * catalogue of authorised partner stores and suppliers every hour and emails new matches at most once a day. Double opt-in,
 * one-click stop, nothing is ever bought for the shopper.
 */
export function PriceWatchForm({ initialRequest = '', initialBudget, initialCurrency = 'USD', initialCountry = 'US', source = 'watch', compact = false }:
  { initialRequest?: string; initialBudget?: number | null; initialCurrency?: string; initialCountry?: string; source?: 'watch' | 'extension' | 'widget'; compact?: boolean }) {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle'); const [msg, setMsg] = useState('');
  return (
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setState('sending');
      const f = new FormData(e.currentTarget);
      const brand = String(f.get('brand') ?? '').trim();
      const res = await fetch('/api/requests', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        email: f.get('email'), request: f.get('request'), maxPrice: Number(f.get('budget')), currency: f.get('currency'), country: f.get('country') || undefined,
        brand: brand || undefined, days: Number(f.get('days')) || 30, source, website: String(f.get('website') ?? '') || undefined }) });
      const d = await res.json().catch(() => null);
      if (res.ok) setState('ok'); else { setState('err'); setMsg(d?.message ?? 'Please check the form and try again.'); }
    }}>
      {!compact && <h2 className="text-lg">Start a Price Watch</h2>}
      <label className="label" htmlFor="pw-request">Product you want</label>
      <input id="pw-request" name="request" required minLength={3} maxLength={300} defaultValue={initialRequest} className="input" placeholder="e.g. 27-inch 4K monitor" />
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div><label className="label" htmlFor="pw-budget">Maximum price</label>
          <input id="pw-budget" name="budget" type="number" min={1} step="any" required defaultValue={initialBudget ?? undefined} className="input" /></div>
        <div><label className="label" htmlFor="pw-cur">Currency</label>
          <select id="pw-cur" name="currency" defaultValue={CURRENCIES.includes(initialCurrency) ? initialCurrency : 'USD'} className="input">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div><label className="label" htmlFor="pw-brand">Preferred brand <span className="font-normal text-ink-500">(optional)</span></label>
          <input id="pw-brand" name="brand" maxLength={60} className="input" placeholder="Any brand" /></div>
        <div><label className="label" htmlFor="pw-country">Deliver to</label>
          <select id="pw-country" name="country" defaultValue={COUNTRIES.some(([c]) => c === initialCountry) ? initialCountry : ''} className="input">
            <option value="">Any country</option>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
      </div>
      <div><label className="label" htmlFor="pw-days">Watch for</label>
        <select id="pw-days" name="days" defaultValue="30" className="input"><option value="30">30 days</option><option value="60">60 days</option><option value="90">90 days</option></select></div>
      <label className="label" htmlFor="pw-email">Email for matches</label>
      <input id="pw-email" name="email" type="email" required maxLength={254} className="input" />
      <div aria-hidden="true" className="hidden"><label htmlFor="pw-website">Leave empty</label><input id="pw-website" name="website" tabIndex={-1} autoComplete="off" /></div>
      <button className="btn-primary w-full" disabled={state === 'sending'}>{state === 'sending' ? 'Saving…' : 'Start watching'}</button>
      {state === 'ok' && <p className="text-sm text-success">Almost done: check your inbox and click the link to confirm. We check every hour and email at most once a day, only with new matches.</p>}
      {state === 'err' && <p className="text-sm text-danger">{msg}</p>}
      <p className="text-xs text-ink-500">Free. We never buy anything for you. Every email has a one-click stop link.</p>
    </form>
  );
}
