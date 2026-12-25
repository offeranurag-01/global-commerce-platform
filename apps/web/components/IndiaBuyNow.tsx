'use client';
import { useEffect, useState } from 'react';

/** India checkout config from the API: open or not, and our final prices (GST included). */
export interface IndiaConfig {
  available: boolean; testOnly: boolean; reasons: string[];
  /** deliveryByQty[n - 1] = delivery for n of this item; its length is the most that can be paid for online. */
  items: { id: string; name: string; kind: string; priceInr: number; deliveryByQty: number[]; deliveryText: string | null }[];
}

export async function loadIndiaConfig(): Promise<IndiaConfig | null> {
  try {
    const r = await fetch('/api/india-checkout/config', { credentials: 'same-origin', cache: 'no-store' });
    return r.ok ? ((await r.json()) as IndiaConfig) : null;
  } catch { return null; }
}

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/**
 * "Buy now" for one of our own products in India (Cashfree, 25 Dec 2026). Shown only when the server says online payment is
 * open for this item; otherwise nothing renders and the WhatsApp buttons below stay the way to order.
 */
export function IndiaBuyNow({ itemId, name, priceInr }: { itemId: string; name: string; priceInr: number }) {
  const [cfg, setCfg] = useState<IndiaConfig | null>(null);
  const [qty, setQty] = useState(1);
  useEffect(() => { void loadIndiaConfig().then(setCfg); }, []);
  const item = cfg?.available ? cfg.items.find((i) => i.id === itemId) : undefined;
  if (!item || !item.deliveryByQty.length) return null;
  // The server's price wins; the page price is only a fallback for the first paint.
  const unit = item.priceInr ?? priceInr;
  const delivery = item.deliveryByQty[Math.min(qty, item.deliveryByQty.length) - 1]!;
  return (
    <div className="mt-5 rounded-xl border border-line bg-mist p-4" aria-label={`Buy ${name} online`}>
      {cfg?.testOnly && <p className="mb-2 text-xs font-semibold text-danger">Test mode: no real money is taken.</p>}
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-ink-700">Quantity{' '}
          <select className="ml-1 rounded border border-line bg-white px-2 py-1" value={qty} onChange={(e) => setQty(Number(e.target.value))}>
            {item.deliveryByQty.map((_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <a className="btn-primary rounded-lg px-5 py-2 font-semibold" href={`/checkout/india?item=${encodeURIComponent(itemId)}&qty=${qty}`}>Buy now · {rupees(unit * qty + delivery)}</a>
      </div>
      <p className="mt-2 text-xs text-ink-600">{rupees(unit)} × {qty}{delivery > 0 ? ` + ${rupees(delivery)} delivery` : ', free delivery'}, GST included. Pay by UPI, card or net banking on Cashfree&apos;s secure page. For more than {item.deliveryByQty.length}, order on WhatsApp.</p>
    </div>
  );
}
