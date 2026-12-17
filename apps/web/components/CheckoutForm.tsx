'use client';
import { useEffect, useMemo, useState } from 'react';
import { storedReferral } from './ReferralCapture';

interface Availability { available: boolean; provider: string | null; mode: string | null; reasons: string[] }

/** Direct checkout (S15). The server computes every price; this form only sends the offer, quantity and address. */
/** ownerTest: the signed-in owner's PayPal sandbox test purchase (the server refuses it for anyone else). */
export function CheckoutForm({ offerId, ownerTest = false }: { offerId: string; ownerTest?: boolean }) {
  const [country, setCountry] = useState('US');
  const [avail, setAvail] = useState<Availability | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string[] | null>(null);
  const [referral, setReferral] = useState<string | null>(null);
  useEffect(() => setReferral(storedReferral()), []);
  const idem = useMemo(() => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random()), []);

  useEffect(() => { const m = document.cookie.match(/(?:^|; )market=([A-Z]{2})/); if (m) setCountry(m[1]!); }, []);
  useEffect(() => { fetch(`/api/checkout/availability/${country}`).then((r) => r.json()).then(setAvail).catch(() => setAvail(null)); }, [country]);

  if (!avail) return <p className="text-ink-600">Checking checkout availability…</p>;
  const sandboxOnly = ownerTest && avail.mode === 'sandbox' && avail.reasons.every((r) => r.includes('sandbox'));
  if (!avail.available && !sandboxOnly)
    return (
      <div className="card space-y-2">
        <h2 className="text-lg">Direct checkout isn’t open for {country} yet</h2>
        <ul className="list-disc pl-5 text-sm text-ink-600">{avail.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        <p className="text-sm text-ink-600">You can still compare sellers on the product page and set a price alert.</p>
      </div>
    );

  return (
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null);
      const f = new FormData(e.currentTarget);
      const res = await fetch('/api/checkout/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        email: f.get('email'), country, idempotencyKey: idem, ...(sandboxOnly || (ownerTest && avail.mode === 'sandbox') ? { testMode: true } : {}),
        referralCode: referral ?? undefined, voucherCode: String(f.get('voucher') ?? '').trim() || undefined,
        items: [{ offerId, quantity: Number(f.get('quantity')) || 1 }],
        shippingAddress: { name: f.get('name'), line1: f.get('line1'), line2: f.get('line2') || undefined, city: f.get('city'), region: f.get('region') || undefined, postalCode: f.get('postalCode'), country },
      }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.approveUrl) { location.href = j.approveUrl; return; }
      setBusy(false); setError(j?.message?.reasons ?? j?.reasons ?? [j?.message ?? 'Checkout failed. Please try again.']);
    }}>
      {ownerTest && <p className="rounded bg-amber-100 px-3 py-2 text-sm font-semibold">Owner test purchase: PayPal sandbox, recorded as TEST, never fulfilled or counted as a sale. Pay with a sandbox buyer account.</p>}
      {avail.mode === 'sandbox' && !ownerTest && <p className="rounded bg-amber-100 px-3 py-2 text-sm">Test mode: payments go to the PayPal sandbox; no real money is charged.</p>}
      <label className="label" htmlFor="c-email">Email</label><input id="c-email" name="email" type="email" required className="input" />
      <label className="label" htmlFor="c-qty">Quantity</label><input id="c-qty" name="quantity" type="number" min={1} max={20} defaultValue={1} className="input" />
      <label className="label" htmlFor="c-name">Full name</label><input id="c-name" name="name" required className="input" />
      <label className="label" htmlFor="c-line1">Address</label><input id="c-line1" name="line1" required className="input" />
      <input aria-label="Address line 2" name="line2" className="input" />
      <label className="label" htmlFor="c-city">City</label><input id="c-city" name="city" required className="input" />
      <label className="label" htmlFor="c-region">State / region</label><input id="c-region" name="region" className="input" />
      <label className="label" htmlFor="c-zip">Postal code</label><input id="c-zip" name="postalCode" required className="input" />
      <label className="label" htmlFor="c-voucher">Voucher code (optional)</label><input id="c-voucher" name="voucher" className="input" maxLength={12} autoComplete="off" />
      {referral && <p className="text-sm text-teal-700">Referral code {referral} applied: first orders get up to 5% off (shown on the PayPal page). <a href="/refer" className="underline">Terms</a></p>}
      <p className="text-sm text-ink-600">Delivering to <strong>{country}</strong> (change the market in the header).</p>
      <button disabled={busy} className="btn-primary w-full">{busy ? 'Opening PayPal…' : 'Pay with PayPal'}</button>
      {error && <ul className="text-sm text-danger">{error.map((x) => <li key={x}>{x}</li>)}</ul>}
    </form>
  );
}
