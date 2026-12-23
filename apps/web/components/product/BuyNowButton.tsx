'use client';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';

/** Cookie-free funnel count (no identifier stored): see POST /api/funnel/:step. */
export function countStep(step: 'buy_now_click' | 'checkout_open' | 'checkout_blocked', country: string) {
  try {
    void fetch(`/api/funnel/${step}`, { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true, body: JSON.stringify(/^[A-Z]{2}$/.test(country) ? { country } : {}) }).catch(() => undefined);
  } catch { /* counting never blocks the shopper */ }
}

export function marketCountry(): string {
  const m = typeof document !== 'undefined' ? document.cookie.match(/(?:^|; )market=([A-Z]{2})/) : null;
  return m ? m[1]! : 'US';
}

/**
 * Buy now only where BuySense checkout is actually open for the shopper's country (the country they picked, US by default,
 * the same rule the checkout uses). Elsewhere the shopper gets an honest next step instead of a dead end (23 Dec).
 */
export function BuyNowButton({ offerId, shipsTo, otherStores }: { offerId: string; shipsTo: string; otherStores: boolean }) {
  const [country, setCountry] = useState<string | null>(null);
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    const c = marketCountry(); setCountry(c);
    fetch(`/api/checkout/availability/${c}`).then((r) => (r.ok ? r.json() : null)).then((a) => setOpen(a ? !!a.available : null)).catch(() => setOpen(null));
  }, []);
  if (open === false && country) {
    return (
      <div className="mt-6 rounded-xl bg-mist p-4 text-sm text-ink-700">
        <p className="font-semibold text-ink-900">BuySense checkout isn’t open for {country} yet</p>
        <p className="mt-1">This price is for delivery to {shipsTo}. {otherStores ? 'Other stores are listed below. ' : ''}We can look for a seller who delivers to {country}.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <a href="/assistant#find-it" className="btn-primary">Find it for me in {country}</a>
          <a href="#price-alert" className="btn-ghost"><Icon name="bell" size={18} />Price alert</a>
        </div>
      </div>
    );
  }
  return (<>
    <a href={`/checkout?offer=${offerId}`} onClick={() => countStep('buy_now_click', country ?? marketCountry())} className="btn-primary btn-lg mt-6 w-full">Buy now</a>
    <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-ink-500"><Icon name="lock" size={14} />Secure checkout with PayPal. Total shown before you pay.</p>
  </>);
}
