'use client';
import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { formFetch, formErrorMessage } from '@/lib/form-errors';
import { countStep, marketCountry } from '@/lib/funnel';

/**
 * "Tell us your quantity and city" on each own-product page (24 Dec 2026). It posts a normal business request to /api/rfq,
 * so the request is saved, the buyer gets the double opt-in email and the team alert fires, exactly as on /rfq/new.
 * The page is recorded in the request's link tags (utm_source 'our-products', utm_campaign = the page slug), so Admin can
 * count requests per product page. A tag already on the visitor's link (a post or email) is kept as the source instead.
 */
export function ProductEnquiry({ product, slug, unit, country }: { product: string; slug: string; unit: string; /** Set for India-only products. */ country?: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle'); const [msg, setMsg] = useState(''); const [sent, setSent] = useState(false);
  const [started, setStarted] = useState(false);
  if (state === 'ok') return (
    <div className="card" role="status">
      <p className="flex items-center gap-2 font-semibold text-ink-900"><Icon name="checkCircle" className="text-teal-700" />Thank you, we have your request.</p>
      <p className="mt-2 text-sm text-ink-600">{sent ? 'We sent you an email with a link. Please click it so we can reply with the price, stock and delivery cost for your city.' : 'The confirmation email could not be sent right now. We have your request; you can also message us on WhatsApp.'}</p>
    </div>
  );
  return (
    <form className="card space-y-4" onInput={() => { if (!started) { setStarted(true); countStep('rfq_form_start', marketCountry()); } }} onSubmit={async (e) => {
      e.preventDefault(); setState('sending');
      const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '').trim();
      const q = new URLSearchParams(window.location.search);
      const details = [`Quantity: ${s('quantity')} ${unit}`, `City: ${s('city')}`, s('note') && `Note: ${s('note')}`, `Product page: /our-products/${slug}`].filter(Boolean).join('\n');
      const res = await formFetch('/api/rfq', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        email: s('email'), product, details, quantity: Number(f.get('quantity')), currency: 'INR', country, website: s('website') || undefined,
        utmSource: q.get('utm_source') ?? 'our-products', utmCampaign: q.get('utm_source') ? (q.get('utm_campaign') ?? slug) : slug }) })
        .catch((x: Error) => { setState('err'); setMsg(x.message); countStep('rfq_submit_error', marketCountry()); return null; });
      if (!res) return;
      const d = await res.json().catch(() => null);
      if (res.ok) { setSent(d?.status === 'confirmation_sent'); setState('ok'); countStep('rfq_submit_ok', marketCountry()); }
      else { setState('err'); countStep('rfq_submit_error', marketCountry()); setMsg(res.status >= 500 || res.status === 429 ? formErrorMessage(res.status, d) : (d?.message ?? 'Please check the form and try again.')); }
    }}>
      <h2 className="text-lg">Tell us your quantity and city</h2>
      <p className="text-sm text-ink-600">We reply with the price, stock and delivery cost before you pay. No payment is taken here.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="pe-qty">Quantity ({unit})</label>
          <input id="pe-qty" name="quantity" type="number" inputMode="numeric" min={1} step={1} required className="input" /></div>
        <div><label className="label" htmlFor="pe-city">City</label>
          <input id="pe-city" name="city" required minLength={2} maxLength={80} className="input" autoComplete="address-level2" /></div>
      </div>
      <div><label className="label" htmlFor="pe-email">Email</label>
        <input id="pe-email" name="email" type="email" required maxLength={254} className="input" autoComplete="email" /></div>
      <div><label className="label" htmlFor="pe-note">Anything else (optional)</label>
        <textarea id="pe-note" name="note" maxLength={500} rows={2} className="input" placeholder="Packing, delivery date, use" /></div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <button type="submit" className="btn-primary w-full sm:w-auto" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send my request'}</button>
      {state === 'err' && <p className="text-sm text-red-700" role="alert">{msg}</p>}
      <p className="text-xs text-ink-500">We use your email only to answer this request. You confirm it by email first.</p>
    </form>
  );
}
