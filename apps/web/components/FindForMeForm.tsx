'use client';
import { useState } from 'react';
import { FormDraft } from '@/lib/form-draft';
import { formFetch } from '@/lib/form-errors';

const CURRENCIES = ['USD', 'INR', 'GBP', 'EUR', 'CAD', 'AUD', 'SGD', 'AED'];

/**
 * "Find it for me" (owner 17 Dec 2026): the shopper leaves a need and a budget; BuySense agents look for it (A62 asks
 * suppliers, A40 watches the catalogue) and email matches. Nothing is ever bought for the shopper.
 */
export function FindForMeForm({ initialRequest = '', initialBudget, initialCurrency = 'USD', compact = false, source }: { initialRequest?: string; initialBudget?: number | null; initialCurrency?: string; compact?: boolean; source?: 'empty_search' }) {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle'); const [msg, setMsg] = useState('');
  return (
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setState('sending');
      const f = new FormData(e.currentTarget);
      const res = await formFetch('/api/requests', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        email: f.get('email'), request: f.get('request'), maxPrice: Number(f.get('budget')), currency: f.get('currency'), ...(source ? { source } : {}), website: String(f.get('website') ?? '') || undefined }) });
      const d = await res.json().catch(() => null);
      if (res.ok) setState('ok'); else { setState('err'); setMsg(d?.message ?? 'Please check the form and try again.'); }
    }}>
      <h2 className="text-lg">{source === 'empty_search' ? 'We’ll find it for you within 24 hours' : compact ? 'Can’t find it? Let our agent look for you' : 'Find it for me'}</h2>
      <p className="text-sm text-ink-600">{source === 'empty_search'
        ? 'Add your budget and email. After you confirm by email, our agent searches stores and sellers and emails you first options with their prices within 24 hours. Free. We never buy anything for you: you choose.'
        : 'Tell us what you need and your budget. Our product agents look for it at partner stores and suppliers, and we email you real matches with every store’s price. We never buy anything for you: you choose.'}</p>
      <label className="label" htmlFor="ffm-request">What do you need?</label>
      <input id="ffm-request" name="request" required minLength={3} maxLength={300} defaultValue={initialRequest} className="input" placeholder="e.g. noise-cancelling headphones for travel" />
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div><label className="label" htmlFor="ffm-budget">Budget (max)</label>
          <input id="ffm-budget" name="budget" type="number" min={1} step="any" required defaultValue={initialBudget ?? undefined} className="input" /></div>
        <div><label className="label" htmlFor="ffm-cur">Currency</label>
          <select id="ffm-cur" name="currency" defaultValue={CURRENCIES.includes(initialCurrency) ? initialCurrency : 'USD'} className="input">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></div>
      </div>
      <label className="label" htmlFor="ffm-email">Email for the matches</label>
      <input id="ffm-email" name="email" type="email" required maxLength={254} className="input" />
      <div aria-hidden="true" className="hidden"><label htmlFor="ffm-website">Leave empty</label><input id="ffm-website" name="website" tabIndex={-1} autoComplete="off" /></div>
      <button className="btn-primary w-full" disabled={state === 'sending'}>{state === 'sending' ? 'Saving…' : 'Start looking'}</button>
      {state === 'ok' && <p className="text-sm text-success">Almost done: check your inbox and click the link to confirm.{source === 'empty_search' ? ' First options arrive within 24 hours of confirming.' : ''} We email at most once a day, only with new matches, for 30 days.</p>}
      {state === 'err' && <p className="text-sm text-danger">{msg}</p>}
      <FormDraft id="find-it" />
    </form>
  );
}
