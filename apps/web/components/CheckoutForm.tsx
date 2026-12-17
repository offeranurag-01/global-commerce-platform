'use client';
import { useEffect, useMemo, useState } from 'react';
import { storedReferral } from './ReferralCapture';

interface Quote {
  title: string; slug: string; image: string | null; variant: string | null; model: string; currency: string;
  unitPrice: number; listPrice: number | null; quantity: number; subtotal: number; shipping: number | null; shippingIncluded: boolean;
  tax: number; total: number | null; deliveryInfo: string | null; available: boolean; reasons: string[];
}
const money = (n: number, c: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency: c }).format(n);

/** Order summary: every figure comes from the server (GET /api/checkout/quote), the same rules the order uses. */
function OrderSummary({ q }: { q: Quote }) {
  return (
    <section aria-label="Order summary" className="card mb-4 space-y-3">
      <h2 className="text-lg">Order summary</h2>
      <div className="flex gap-3">
        {q.image ? <img src={q.image} alt={q.title} className="h-20 w-20 shrink-0 rounded object-cover" /> : <div className="h-20 w-20 shrink-0 rounded bg-ink-100" />}
        <div className="min-w-0 text-sm">
          <a href={`/p/${q.slug}`} className="font-semibold underline-offset-2 hover:underline">{q.title}</a>
          {q.variant && <p className="text-ink-600">{q.variant}</p>}
          <p className="text-ink-600">{money(q.unitPrice, q.currency)} each × {q.quantity}</p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-y-1 text-sm">
        <dt>Subtotal</dt><dd className="text-right">{money(q.subtotal, q.currency)}</dd>
        <dt>Shipping</dt><dd className="text-right">{q.model === 'digital' ? 'None (digital)' : q.shipping == null ? 'Not available' : q.shippingIncluded ? 'Included (free)' : money(q.shipping, q.currency)}</dd>
        <dt>Taxes</dt><dd className="text-right">{money(q.tax, q.currency)}</dd>
        <dt className="border-t pt-1 font-semibold">Total to pay</dt><dd className="border-t pt-1 text-right font-semibold">{q.total == null ? '—' : money(q.total, q.currency)}</dd>
      </dl>
      <p className="text-xs text-ink-600">No extra tax is added at checkout. Voucher or referral discounts are taken off on the PayPal page before you pay.{q.deliveryInfo ? ` Delivery: ${q.deliveryInfo}.` : ''}</p>
      {!q.available && <ul className="text-sm text-danger">{q.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
    </section>
  );
}

interface Availability { available: boolean; provider: string | null; mode: string | null; reasons: string[] }

/** Direct checkout (S15). The server computes every price; this form only sends the offer, quantity and address. */
/** ownerTest: the signed-in owner's PayPal sandbox test purchase (the server refuses it for anyone else). */
export function CheckoutForm({ offerId, ownerTest = false }: { offerId: string; ownerTest?: boolean }) {
  const [country, setCountry] = useState('US');
  const [avail, setAvail] = useState<Availability | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string[] | null>(null);
  const [referral, setReferral] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [quote, setQuote] = useState<Quote | null>(null);
  useEffect(() => setReferral(storedReferral()), []);
  const idem = useMemo(() => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random()), []);

  useEffect(() => { const m = document.cookie.match(/(?:^|; )market=([A-Z]{2})/); if (m) setCountry(m[1]!); }, []);
  useEffect(() => { fetch(`/api/checkout/availability/${country}`).then((r) => r.json()).then(setAvail).catch(() => setAvail(null)); }, [country]);

  useEffect(() => {
    const ctl = new AbortController();
    const t = setTimeout(() => fetch(`/api/checkout/quote/${offerId}?country=${country}&qty=${qty}`, { signal: ctl.signal }).then((r) => (r.ok ? r.json() : null)).then(setQuote).catch(() => {}), 200);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [offerId, country, qty]);

  if (!avail) return <p className="text-ink-600">Checking checkout availability…</p>;
  const sandboxOnly = ownerTest && avail.mode === 'sandbox' && avail.reasons.every((r) => r.includes('sandbox'));
  if (!avail.available && !sandboxOnly)
    return (
      <>{quote && <OrderSummary q={quote} />}<div className="card space-y-2">
        <h2 className="text-lg">Direct checkout isn’t open for {country} yet</h2>
        <ul className="list-disc pl-5 text-sm text-ink-600">{avail.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        <p className="text-sm text-ink-600">You can still compare sellers on the product page and set a price alert.</p>
      </div></>
    );

  return (
    <>{quote ? <OrderSummary q={quote} /> : <p className="mb-4 text-sm text-ink-600">Loading order summary…</p>}
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null);
      const f = new FormData(e.currentTarget);
      const res = await fetch('/api/checkout/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        email: f.get('email'), country, idempotencyKey: idem, ...(sandboxOnly || (ownerTest && avail.mode === 'sandbox') ? { testMode: true } : {}),
        referralCode: referral ?? undefined, voucherCode: String(f.get('voucher') ?? '').trim() || undefined,
        items: [{ offerId, quantity: qty }],
        shippingAddress: { name: f.get('name'), line1: f.get('line1'), line2: f.get('line2') || undefined, city: f.get('city'), region: f.get('region') || undefined, postalCode: f.get('postalCode'), country },
      }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.approveUrl) { location.href = j.approveUrl; return; }
      setBusy(false); setError(j?.message?.reasons ?? j?.reasons ?? [j?.message ?? 'Checkout failed. Please try again.']);
    }}>
      {ownerTest && <p className="rounded bg-amber-100 px-3 py-2 text-sm font-semibold">Owner test purchase: PayPal sandbox, recorded as TEST, never fulfilled or counted as a sale. Pay with a sandbox buyer account.</p>}
      {avail.mode === 'sandbox' && !ownerTest && <p className="rounded bg-amber-100 px-3 py-2 text-sm">Test mode: payments go to the PayPal sandbox; no real money is charged.</p>}
      <label className="label" htmlFor="c-email">Email</label><input id="c-email" name="email" type="email" required className="input" />
      <label className="label" htmlFor="c-qty">Quantity</label><input id="c-qty" name="quantity" type="number" min={1} max={20} value={qty} onChange={(e) => setQty(Math.min(20, Math.max(1, Math.floor(Number(e.target.value) || 1))))} className="input" />
      <label className="label" htmlFor="c-name">Full name</label><input id="c-name" name="name" required className="input" />
      <label className="label" htmlFor="c-line1">Address</label><input id="c-line1" name="line1" required className="input" />
      <input aria-label="Address line 2" name="line2" className="input" />
      <label className="label" htmlFor="c-city">City</label><input id="c-city" name="city" required className="input" />
      <label className="label" htmlFor="c-region">State / region</label><input id="c-region" name="region" className="input" />
      <label className="label" htmlFor="c-zip">Postal code</label><input id="c-zip" name="postalCode" required className="input" />
      <label className="label" htmlFor="c-voucher">Voucher code (optional)</label><input id="c-voucher" name="voucher" className="input" maxLength={12} autoComplete="off" />
      {referral && <p className="text-sm text-teal-700">Referral code {referral} applied: first orders get up to 5% off (shown on the PayPal page). <a href="/refer" className="underline">Terms</a></p>}
      <p className="text-sm text-ink-600">Delivering to <strong>{country}</strong> (change the market in the header).</p>
      <button disabled={busy || (quote != null && !quote.available)} className="btn-primary w-full">{busy ? 'Opening PayPal…' : quote?.total != null ? `Pay ${money(quote.total, quote.currency)} with PayPal` : 'Pay with PayPal'}</button>
      {error && <ul className="text-sm text-danger">{error.map((x) => <li key={x}>{x}</li>)}</ul>}
    </form></>
  );
}
