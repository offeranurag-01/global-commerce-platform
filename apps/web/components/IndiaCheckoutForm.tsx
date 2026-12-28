'use client';
import { useEffect, useMemo, useState } from 'react';
import { loadIndiaConfig, rupees, type IndiaConfig } from './IndiaBuyNow';
import { storedAffiliate } from './ReferralCapture';

declare global { interface Window { Cashfree?: (o: { mode: 'sandbox' | 'production' }) => { checkout: (o: { paymentSessionId: string; redirectTarget: '_self' }) => Promise<unknown> } } }

const SDK = 'https://sdk.cashfree.com/js/v3/cashfree.js';
function loadSdk(): Promise<void> {
  if (window.Cashfree) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script'); s.src = SDK; s.async = true;
    s.onload = () => resolve(); s.onerror = () => reject(new Error('payment page did not load'));
    document.head.appendChild(s);
  });
}

const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];

/** India checkout for one own product: the buyer's details, then Cashfree's page. Totals shown come from the server's prices. */
export function IndiaCheckoutForm({ itemId, quantity }: { itemId: string; quantity: number }) {
  const [cfg, setCfg] = useState<IndiaConfig | null | undefined>(undefined);
  const [f, setF] = useState({ name: '', email: '', phone: '', line1: '', line2: '', city: '', state: 'Uttar Pradesh', pincode: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idem = useMemo(() => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`), []);
  useEffect(() => { void loadIndiaConfig().then(setCfg); }, []);
  if (cfg === undefined) return <p>Loading…</p>;
  const item = cfg?.available ? cfg.items.find((i) => i.id === itemId) : undefined;
  if (!cfg || !item || quantity < 1 || quantity > item.deliveryByQty.length) return <p className="rounded-lg bg-mist p-4">Online payment is not open for this item right now. Please order on WhatsApp from the product page.</p>;
  const delivery = item.deliveryByQty[quantity - 1]!;
  const total = item.priceInr * quantity + delivery;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function pay(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      const res = await fetch('/api/india-checkout/orders', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        idempotencyKey: idem, items: [{ id: itemId, quantity }], affiliateCode: storedAffiliate() ?? undefined, name: f.name, email: f.email, phone: f.phone,
        address: { line1: f.line1, line2: f.line2 || undefined, city: f.city, state: f.state, pincode: f.pincode } }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.paymentSessionId) throw new Error(typeof j.message === 'string' ? j.message : 'The payment page could not be opened. Please try again.');
      await loadSdk();
      await window.Cashfree!({ mode: j.mode === 'production' ? 'production' : 'sandbox' }).checkout({ paymentSessionId: j.paymentSessionId, redirectTarget: '_self' });
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  const input = 'mt-1 w-full rounded border border-line bg-white px-3 py-2';
  return (
    <div className="grid gap-8 md:grid-cols-[1fr_320px]">
      <form onSubmit={pay} className="space-y-4">
        <label className="block text-sm">Full name<input className={input} required minLength={2} maxLength={100} value={f.name} onChange={set('name')} autoComplete="name" /></label>
        <label className="block text-sm">Mobile number<input className={input} required inputMode="tel" pattern="(\+91|0)?[ -]?[6-9][0-9 -]{9,11}" value={f.phone} onChange={set('phone')} autoComplete="tel" placeholder="10-digit mobile" /></label>
        <label className="block text-sm">Email<input className={input} required type="email" maxLength={254} value={f.email} onChange={set('email')} autoComplete="email" /></label>
        <label className="block text-sm">Address<input className={input} required minLength={3} maxLength={200} value={f.line1} onChange={set('line1')} autoComplete="address-line1" /></label>
        <label className="block text-sm">Area, landmark (optional)<input className={input} maxLength={200} value={f.line2} onChange={set('line2')} autoComplete="address-line2" /></label>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm">City<input className={input} required minLength={2} maxLength={100} value={f.city} onChange={set('city')} autoComplete="address-level2" /></label>
          <label className="block text-sm">State<select className={input} value={f.state} onChange={set('state')}>{STATES.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="block text-sm">PIN code<input className={input} required inputMode="numeric" pattern="[1-9][0-9]{5}" value={f.pincode} onChange={set('pincode')} autoComplete="postal-code" /></label>
        </div>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full rounded-lg px-5 py-3 font-semibold disabled:opacity-60">{busy ? 'Opening the payment page…' : `Pay ${rupees(total)}`}</button>
        <p className="text-xs text-ink-600">You pay on Cashfree&apos;s secure page by UPI, card or net banking. We never see or store your card or bank details.</p>
      </form>
      <aside className="rounded-xl border border-line bg-white p-5" aria-label="Order summary">
        {cfg.testOnly && <p className="mb-3 text-xs font-semibold text-danger">Test mode: no real money is taken.</p>}
        <h2 className="text-lg">Order summary</h2>
        <p className="mt-3 text-sm">{item.name}</p>
        <dl className="mt-3 space-y-2 text-sm tabular">
          <div className="flex justify-between"><dt className="text-ink-600">{rupees(item.priceInr)} × {quantity}</dt><dd>{rupees(item.priceInr * quantity)}</dd></div>
          <div className="flex justify-between"><dt className="text-ink-600">Delivery in India</dt><dd>{delivery > 0 ? rupees(delivery) : 'Free'}</dd></div>
          <div className="flex justify-between border-t border-line pt-2 font-semibold"><dt>Total, GST included</dt><dd>{rupees(total)}</dd></div>
        </dl>
      </aside>
    </div>
  );
}
