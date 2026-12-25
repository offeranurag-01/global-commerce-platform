'use client';
import { useEffect, useState } from 'react';
import { rupees } from './IndiaBuyNow';

interface Status { orderRef: string; status: string; totalInr: number; testOnly: boolean; items: { name: string; quantity: number; lineInr: number }[]; deliveryInr: number }

/** After Cashfree's page: asks our server, which checks the order with Cashfree. This page itself never marks an order paid. */
export function IndiaOrderStatus({ orderRef }: { orderRef: string }) {
  const [s, setS] = useState<Status | null>(null);
  const [tries, setTries] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch(`/api/india-checkout/orders/${encodeURIComponent(orderRef)}`, { cache: 'no-store' });
        if (!r.ok) { setFailed(true); return; }
        const j = (await r.json()) as Status;
        if (stop) return;
        setS(j);
        if ((j.status === 'payment_pending' || j.status === 'created') && tries < 10) setTimeout(() => setTries((t) => t + 1), 3000);
      } catch { setFailed(true); }
    };
    void tick();
    return () => { stop = true; };
  }, [orderRef, tries]);
  if (failed) return <p>We could not find this order. If money was taken, write to us with the order number and we will check it.</p>;
  if (!s) return <p>Checking your payment with Cashfree…</p>;
  const paid = ['paid', 'shipped', 'delivered'].includes(s.status);
  return (
    <div className="space-y-3">
      {s.testOnly && <p className="text-sm font-semibold text-danger">Test payment: not a real order.</p>}
      {paid ? <p className="text-lg font-semibold text-teal-700">Payment received. Thank you!</p>
        : s.status === 'payment_pending' || s.status === 'created' ? <p>Waiting for Cashfree to confirm the payment… {tries >= 10 ? 'This is taking longer than usual; we will email you as soon as it is confirmed.' : ''}</p>
        : <p>The payment did not go through ({s.status}). No money was taken for this order; you can try again or order on WhatsApp.</p>}
      <p className="text-sm text-ink-600">Order {s.orderRef}</p>
      <ul className="text-sm">{s.items.map((i) => <li key={i.name}>{i.name} × {i.quantity}: {rupees(i.lineInr)}</li>)}</ul>
      <p className="text-sm">Delivery: {s.deliveryInr > 0 ? rupees(s.deliveryInr) : 'free'} · Total {rupees(s.totalInr)}, GST included</p>
      {paid && <p className="text-sm text-ink-600">We have emailed your receipt and will message you when the parcel is sent.</p>}
    </div>
  );
}
