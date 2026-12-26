'use client';
import { useEffect, useState } from 'react';
import { WORLD_COUNTRIES, SCOPE_EXCLUDED_COUNTRIES } from '@gacp/core';

// Owner's rule: every country except Pakistan and sanctioned ones (the API refuses those too).
const DELIVERY_COUNTRIES = WORLD_COUNTRIES.filter(([c]) => !SCOPE_EXCLUDED_COUNTRIES.includes(c));
import { Icon } from '@/components/ui/Icon';
import { REQUEST_UNITS, WHATSAPP_CONSENT_TEXT } from '@gacp/core';
import { formFetch, formErrorMessage } from '@/lib/form-errors';
import { FormDraft } from '@/lib/form-draft';
import { countStep } from '@/lib/funnel';

const CURRENCIES = ['USD', 'INR', 'GBP', 'EUR', 'CAD', 'AUD', 'SGD', 'AED'];

/** What happens after posting. Every step is something the system really does; nothing here is simulated. */
function Progress({ confirmed }: { confirmed: boolean }) {
  const steps: [string, string, boolean][] = [
    ['Request received', 'Saved and copied to our purchasing desk.', true],
    ['Confirm by email', confirmed ? 'We sent you a link. The request starts when you click it.' : 'The confirmation email could not be sent right now. Please try again later.', false],
    ['We search', 'We start searching suppliers worldwide right away and email you what we have found within 24-48 hours (a search update, not a quote).', false],
    ['Quotes and matches', 'Real matches are emailed (at most once a day, 30 days). Approved suppliers may quote.', false],
  ];
  return (
    <ol className="mt-2 space-y-3">
      {steps.map(([t, x, done], i) => (
        <li key={t} className="flex gap-3">
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done ? 'bg-teal-700 text-white' : i === 1 ? 'bg-amber-100 text-ink-900 ring-1 ring-amber-500' : 'bg-ink-100 text-ink-500'}`}>{done ? <Icon name="check" size={14} /> : i + 1}</span>
          <span><strong className="block text-sm text-ink-900">{t}</strong><span className="text-sm text-ink-600">{x}</span></span>
        </li>
      ))}
    </ol>
  );
}

/**
 * BuySense RFQ: post a request for quotation in three required fields (what, how much, email; 23 Dec: price ceiling optional); everything else is optional and folded away.
 * Payload is unchanged (POST /api/rfq: email, company, product, details, quantity, unit, maxUnitPrice, currency, neededBy, country, website).
 */
export function RfqForm({ defaultProduct, defaultDetails }: { defaultProduct?: string; defaultDetails?: string } = {}) {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle'); const [msg, setMsg] = useState(''); const [sent, setSent] = useState(false);
  const [country, setCountry] = useState(''); const [ref, setRef] = useState<string | undefined>();
  const [pre, setPre] = useState<{ product?: string; qty?: string; max?: string; cur?: string }>({});
  // Cookie-free counts (23 Dec): did a visitor start the form, and did posting work? Shows where people stop.
  const [started, setStarted] = useState(false);
  const start = () => { if (!started) { setStarted(true); countStep('rfq_form_start', country); } };
  useEffect(() => { const m = document.cookie.match(/(?:^|; )market=([A-Z]{2})/); setCountry(m?.[1] ?? '');
    // Consultant code (owner 21 Dec): /rfq/new?ref=CODE links the request to the consultant who sent the client.
    const q = new URLSearchParams(window.location.search);
    const r = q.get('ref')?.toUpperCase(); if (r && /^[A-Z0-9]{6,12}$/.test(r)) setRef(r);
    // "Are you overpaying?" (22 Dec): one click from a checked quote line fills product, quantity and the price to beat.
    const num = (v: string | null) => (v && /^\d+(\.\d+)?$/.test(v) ? v : undefined);
    setPre({ product: q.get('product')?.slice(0, 300) || undefined, qty: num(q.get('qty')), max: num(q.get('max')), cur: CURRENCIES.includes(q.get('cur') ?? '') ? q.get('cur')! : undefined }); }, []);
  if (state === 'ok') return (
    <div className="card" role="status">
      <h2 className="flex items-center gap-2 text-xl"><Icon name="checkCircle" className="text-teal-700" />Request posted</h2>
      <Progress confirmed={sent} />
      <button type="button" className="btn-ghost mt-6" onClick={() => setState('idle')}>Post another request</button>
    </div>
  );
  return (
    <form className="card space-y-5 p-6" onInput={start} onSubmit={async (e) => {
      e.preventDefault(); setState('sending');
      const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '').trim() || undefined;
      const q = new URLSearchParams(window.location.search); // source tags from the link the buyer clicked
      const res = await formFetch('/api/rfq', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        email: s('email'), company: s('company'), product: s('product'), details: s('details'), quantity: Number(f.get('quantity')), unit: s('unit'),
        maxUnitPrice: Number(f.get('maxUnitPrice')) > 0 ? Number(f.get('maxUnitPrice')) : undefined, currency: s('currency'), neededBy: s('neededBy'), country: s('country')?.toUpperCase(), website: s('website'), ref, supplier: q.get('to') ?? undefined,
        whatsapp: s('whatsapp'), whatsappConsent: f.get('whatsappConsent') === 'on',
        utmSource: q.get('utm_source') ?? undefined, utmCampaign: q.get('utm_campaign') ?? undefined }) })
        .catch((x: Error) => { setState('err'); setMsg(x.message); countStep('rfq_submit_error', country); return null; });
      if (!res) return;
      const d = await res.json().catch(() => null);
      if (res.ok) { setSent(d?.status === 'confirmation_sent'); setState('ok'); countStep('rfq_submit_ok', country); }
      else { setState('err'); countStep('rfq_submit_error', country); setMsg(res.status >= 500 || res.status === 429 ? formErrorMessage(res.status, d) : (d?.message ?? 'Please check the form and try again.')); }
    }}>
      <div>
        <label className="label" htmlFor="rfq-product">What do you need?</label>
        <input id="rfq-product" name="product" key={pre.product ?? 'p'} defaultValue={pre.product ?? defaultProduct} required minLength={3} maxLength={300} className="input py-3 text-base" placeholder="e.g. Ergonomic office chair with lumbar support" />
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_1.4fr]">
        <div>
          <label className="label" htmlFor="rfq-qty">Quantity</label>
          <div className="flex">
            <input id="rfq-qty" name="quantity" key={pre.qty ?? 'q'} defaultValue={pre.qty} type="number" inputMode="numeric" min={1} step={1} required className="input min-w-0 rounded-r-none" placeholder="100" />
            <label htmlFor="rfq-unit" className="sr-only">Unit</label>
            <select id="rfq-unit" name="unit" defaultValue="" className="input w-40 rounded-l-none border-l-0">{REQUEST_UNITS.map((u) => <option key={u} value={u === 'pieces' ? '' : u}>{u}</option>)}</select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="rfq-max">Most you would pay per unit <span className="font-normal text-ink-500">(optional)</span></label>
          <div className="flex">
            <input id="rfq-max" name="maxUnitPrice" key={pre.max ?? 'm'} defaultValue={pre.max} type="number" inputMode="decimal" min={0.01} step="any" className="input rounded-r-none" placeholder="Leave empty if unsure" />
            <label htmlFor="rfq-cur" className="sr-only">Currency</label>
            <select id="rfq-cur" name="currency" defaultValue={pre.cur ?? (country === 'IN' ? 'INR' : 'USD')} key={`${country}${pre.cur ?? ''}`} className="input w-28 rounded-l-none border-l-0">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
          </div>
        </div>
      </div>
      <div><label className="label" htmlFor="rfq-country">Deliver to (any country)</label><select id="rfq-country" name="country" key={country} defaultValue={country} className="input"><option value="">Not decided</option>{DELIVERY_COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></div>
      <div><label className="label" htmlFor="rfq-email">Work email</label><input id="rfq-email" name="email" type="email" autoComplete="email" required maxLength={254} className="input" placeholder="you@company.com" /><p className="hint">We send one confirmation link. Matches and quotes go here.</p></div>
      <details className="group rounded-xl border border-line bg-mist/60 px-4 py-3">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-ink-800 [&::-webkit-details-marker]:hidden">More details (optional)<Icon name="plus" size={16} className="group-open:hidden" /><Icon name="minus" size={16} className="hidden group-open:block" /></summary>
        <div className="mt-4 space-y-4">
          <div><label className="label" htmlFor="rfq-details">Specifications, brands, certifications, delivery city</label><textarea id="rfq-details" name="details" defaultValue={defaultDetails} maxLength={3000} rows={3} className="input" /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="rfq-by">Needed by</label><input id="rfq-by" name="neededBy" type="date" className="input" /></div>
            <div><label className="label" htmlFor="rfq-company">Company</label><input id="rfq-company" name="company" maxLength={200} autoComplete="organization" className="input" /></div>
          </div>
        </div>
      </details>
      <div>
        <label className="label" htmlFor="rfq-wa">WhatsApp number (optional)</label>
        <input id="rfq-wa" name="whatsapp" type="tel" autoComplete="tel" maxLength={24} className="input" placeholder="+91 98765 43210" />
        <label className="mt-2 flex items-start gap-2 text-sm text-ink-700"><input type="checkbox" name="whatsappConsent" className="mt-1" />
          <span>{WHATSAPP_CONSENT_TEXT}</span></label>
      </div>
      <div aria-hidden="true" className="hidden"><label htmlFor="rfq-web">Leave empty</label><input id="rfq-web" name="website" tabIndex={-1} autoComplete="off" /></div>
      <button className="btn-primary btn-lg w-full" disabled={state === 'sending'}>{state === 'sending' ? 'Posting…' : 'Post request for quotation'}</button>
      <p className="text-center text-xs text-ink-500">Free for buyers. We never buy, pay or accept a quote for you.</p>
      {state === 'err' && <p className="text-sm text-danger" role="alert">{msg}</p>}
      <FormDraft id="rfq" />
    </form>
  );
}
