'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cleanTitle } from '@gacp/core';
import { storedAffiliate, storedReferral } from './ReferralCapture';
import { Icon } from '@/components/ui/Icon';
import { countStep } from '@/components/product/BuyNowButton';
import { importNotice } from '@/lib/import-notice';

interface Quote {
  title: string; slug: string; image: string | null; variant: string | null; model: string; currency: string;
  unitPrice: number; listPrice: number | null; quantity: number; subtotal: number; shipping: number | null; shippingIncluded: boolean;
  tax: number; total: number | null; deliveryInfo: string | null; available: boolean; reasons: string[];
}
const money = (n: number, c: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency: c }).format(n);

/** Order summary: every figure comes from the server (GET /api/checkout/quote), the same rules the order uses. Sticky on desktop. */
function OrderSummary({ q, delivery, country }: { q: Quote; delivery?: string; country?: string }) {
  const duties = q.model === 'digital' ? null : importNotice(country);
  return (
    <section aria-label="Order summary" className="rounded-2xl border border-line bg-white p-5 shadow-card lg:sticky lg:top-6 md:p-6">
      <h2 className="text-lg">Order summary</h2>
      <div className="mt-4 flex gap-4">
        {q.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={q.image} alt="" referrerPolicy="no-referrer" className="h-20 w-20 shrink-0 rounded-lg border border-line bg-mist object-contain p-1" /> : <div className="h-20 w-20 shrink-0 rounded-lg bg-mist" />}
        <div className="min-w-0 text-sm">
          <a href={`/p/${q.slug}`} className="line-clamp-2 font-semibold text-ink-900 hover:underline">{cleanTitle(q.title, 80)}</a>
          {q.variant && <p className="text-ink-600">{q.variant}</p>}
          <p className="text-ink-600 tabular">{money(q.unitPrice, q.currency)} × {q.quantity}</p>
        </div>
      </div>
      <dl className="mt-5 space-y-2 border-t border-line pt-4 text-sm tabular">
        <div className="flex justify-between"><dt className="text-ink-600">Subtotal</dt><dd>{money(q.subtotal, q.currency)}</dd></div>
        <div className="flex justify-between"><dt className="text-ink-600">Shipping</dt><dd>{q.model === 'digital' ? 'None (digital)' : q.shipping == null ? 'Not available' : q.shippingIncluded ? 'Free' : money(q.shipping, q.currency)}</dd></div>
        <div className="flex justify-between"><dt className="text-ink-600">Taxes</dt><dd>{q.tax > 0 ? money(q.tax, q.currency) : 'Included'}</dd></div>
        <div className="flex items-baseline justify-between border-t border-line pt-3"><dt className="font-semibold text-ink-900">Total to pay</dt><dd className="font-display text-2xl font-extrabold text-ink-900">{q.total == null ? '—' : money(q.total, q.currency)}</dd></div>
      </dl>
      {(q.deliveryInfo || delivery) && <p className="mt-4 flex gap-2 rounded-lg bg-mist p-3 text-sm text-ink-700"><Icon name="truck" size={18} className="text-teal-700" /><span><strong>Expected delivery:</strong> {q.deliveryInfo ?? delivery}. Tracking is emailed when it ships.</span></p>}
      {duties && <p className="mt-3 rounded-lg border border-line bg-white p-3 text-sm text-ink-700" role="note"><strong>Import taxes:</strong> {duties}</p>}
      <p className="mt-3 text-xs text-ink-500">No extra tax is added at checkout. Voucher or referral discounts are taken off on the PayPal page before you pay.</p>
      {!q.available && <ul className="mt-3 text-sm text-danger">{q.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
      <ul className="mt-4 space-y-1.5 border-t border-line pt-4 text-xs text-ink-600">
        <li className="flex items-center gap-2"><Icon name="lock" size={14} className="text-teal-700" />Paid securely through PayPal; we never see your card.</li>
        <li className="flex items-center gap-2"><Icon name="returns" size={14} className="text-teal-700" /><a href="/legal/returns" className="underline">Returns and refunds policy</a></li>
      </ul>
    </section>
  );
}

interface Availability { available: boolean; provider: string | null; mode: string | null; reasons: string[] }

/** Direct checkout (S15). The server computes every price; this form only sends the offer, quantity and address. */
/** ownerTest: the signed-in owner's PayPal sandbox test purchase (the server refuses it for anyone else). */
export function CheckoutForm({ offerId, ownerTest = false, delivery, initialQty = 1 }: { offerId: string; ownerTest?: boolean; delivery?: string; initialQty?: number }) {
  const [country, setCountry] = useState('US');
  const [avail, setAvail] = useState<Availability | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string[] | null>(null);
  const [referral, setReferral] = useState<string | null>(null);
  const [qty, setQty] = useState(Math.min(20, Math.max(1, Math.floor(initialQty) || 1)));
  const [quote, setQuote] = useState<Quote | null>(null);
  useEffect(() => setReferral(storedReferral()), []);
  const idem = useMemo(() => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random()), []);

  useEffect(() => { const m = document.cookie.match(/(?:^|; )market=([A-Z]{2})/); if (m) setCountry(m[1]!); }, []);
  useEffect(() => { fetch(`/api/checkout/availability/${country}`).then((r) => r.json()).then(setAvail).catch(() => setAvail(null)); }, [country]);
  // Cookie-free funnel count (23 Dec): one checkout open, or blocked for this country, per page load.
  const counted = useRef(false);
  useEffect(() => { if (!avail || counted.current || ownerTest) return; counted.current = true; countStep(avail.available ? 'checkout_open' : 'checkout_blocked', country); }, [avail, country, ownerTest]);

  useEffect(() => {
    const ctl = new AbortController();
    const t = setTimeout(() => fetch(`/api/checkout/quote/${offerId}?country=${country}&qty=${qty}`, { signal: ctl.signal }).then((r) => (r.ok ? r.json() : null)).then(setQuote).catch(() => {}), 200);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [offerId, country, qty]);

  if (!avail) return <p className="text-ink-600" role="status">Checking checkout availability…</p>;
  const summary = quote ? <OrderSummary q={quote} delivery={delivery} country={country} /> : <p className="text-sm text-ink-600" role="status">Loading order summary…</p>;
  const sandboxOnly = ownerTest && avail.mode === 'sandbox' && avail.reasons.every((r) => r.includes('sandbox'));
  if (!avail.available && !sandboxOnly)
    return (
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]"><div className="card space-y-2 self-start">
        <h2 className="text-lg">Direct checkout isn’t open for {country} yet</h2>
        <ul className="list-disc pl-5 text-sm text-ink-600">{avail.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        <p className="text-sm text-ink-600">You can still compare sellers on the product page and set a price alert, or ask us to find a seller who delivers to {country}.</p>
        <a href="/assistant#find-it" className="btn-primary inline-flex">Find it for me in {country}</a>
      </div><div>{quote && <OrderSummary q={quote} delivery={delivery} country={country} />}</div></div>
    );

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
    <div className="order-1 lg:order-2">{summary}</div>
    <form className="order-2 space-y-6 lg:order-1" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null);
      const f = new FormData(e.currentTarget);
      const res = await fetch('/api/checkout/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        email: f.get('email'), country, idempotencyKey: idem, ...(sandboxOnly || (ownerTest && avail.mode === 'sandbox') ? { testMode: true } : {}),
        referralCode: referral ?? undefined, voucherCode: String(f.get('voucher') ?? '').trim() || undefined, affiliateCode: storedAffiliate() ?? undefined,
        items: [{ offerId, quantity: qty }],
        shippingAddress: { name: f.get('name'), line1: f.get('line1'), line2: f.get('line2') || undefined, city: f.get('city'), region: f.get('region') || undefined, postalCode: f.get('postalCode'), country },
      }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.approveUrl) { location.href = j.approveUrl; return; }
      setBusy(false); setError(j?.message?.reasons ?? j?.reasons ?? [j?.message ?? 'Checkout failed. Please try again.']);
    }}>
      {ownerTest && <p className="rounded-lg bg-amber-100 px-3 py-2 text-sm font-semibold">Owner test purchase: PayPal sandbox, recorded as TEST, never fulfilled or counted as a sale. Pay with a sandbox buyer account.</p>}
      {avail.mode === 'sandbox' && !ownerTest && <p className="rounded-lg bg-amber-100 px-3 py-2 text-sm">Test mode: payments go to the PayPal sandbox; no real money is charged.</p>}
      <fieldset className="card space-y-4 p-5 md:p-6">
        <legend className="float-left mb-1 flex w-full items-center gap-2 font-display text-lg font-bold"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink-900 text-xs text-white">1</span>Contact</legend>
        <div className="clear-both"><label className="label" htmlFor="c-email">Email</label><input id="c-email" name="email" type="email" autoComplete="email" required className="input" /><p className="hint">Order confirmation and tracking are sent here.</p></div>
        <div className="w-32"><label className="label" htmlFor="c-qty">Quantity</label><input id="c-qty" name="quantity" type="number" inputMode="numeric" min={1} max={20} value={qty} onChange={(e) => setQty(Math.min(20, Math.max(1, Math.floor(Number(e.target.value) || 1))))} className="input" /></div>
      </fieldset>
      <fieldset className="card space-y-4 p-5 md:p-6">
        <legend className="float-left mb-1 flex w-full items-center gap-2 font-display text-lg font-bold"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink-900 text-xs text-white">2</span>Delivery address</legend>
        <div className="clear-both"><label className="label" htmlFor="c-name">Full name</label><input id="c-name" name="name" autoComplete="name" required className="input" /></div>
        <div><label className="label" htmlFor="c-line1">Address</label><input id="c-line1" name="line1" autoComplete="address-line1" required className="input" /></div>
        <div><label className="label" htmlFor="c-line2">Apartment, suite, etc. (optional)</label><input id="c-line2" name="line2" autoComplete="address-line2" className="input" /></div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div><label className="label" htmlFor="c-city">City</label><input id="c-city" name="city" autoComplete="address-level2" required className="input" /></div>
          <div><label className="label" htmlFor="c-region">State / region</label><input id="c-region" name="region" autoComplete="address-level1" className="input" /></div>
          <div><label className="label" htmlFor="c-zip">Postal code</label><input id="c-zip" name="postalCode" autoComplete="postal-code" required className="input" /></div>
        </div>
        <p className="text-sm text-ink-600">Delivering to <strong>{country}</strong>. To change the country, use the country menu on any product page.</p>
      </fieldset>
      <fieldset className="card space-y-4 p-5 md:p-6">
        <legend className="float-left mb-1 flex w-full items-center gap-2 font-display text-lg font-bold"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink-900 text-xs text-white">3</span>Payment</legend>
        <div className="clear-both max-w-xs"><label className="label" htmlFor="c-voucher">Voucher code (optional)</label><input id="c-voucher" name="voucher" className="input" maxLength={12} autoComplete="off" /></div>
        {referral && <p className="text-sm text-teal-700">Referral code {referral} applied: first orders get up to 5% off (shown on the PayPal page). <a href="/refer" className="underline">Terms</a></p>}
        <button disabled={busy || (quote != null && !quote.available)} className="btn-primary btn-lg w-full">{busy ? 'Opening PayPal…' : quote?.total != null ? `Pay ${money(quote.total, quote.currency)} with PayPal` : 'Pay with PayPal'}</button>
        <p className="flex items-center justify-center gap-1.5 text-xs text-ink-500"><Icon name="lock" size={14} />You review and confirm the payment on PayPal’s own page.</p>
        {error && <ul className="text-sm text-danger" role="alert">{error.map((x) => <li key={x}>{x}</li>)}</ul>}
      </fieldset>
    </form>
    </div>
  );
}
