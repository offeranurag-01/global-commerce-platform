import type { Metadata } from 'next';
import { CheckoutForm } from '@/components/CheckoutForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Checkout', robots: { index: false } };

/** Distraction-free checkout: the layout swaps in a minimal header and footer on this route (components/layout/ChromeSwitch). */
export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ offer?: string; test?: string; qty?: string }> }) {
  const { offer, test, qty } = await searchParams;
  return (
    <div className="min-h-[70vh] bg-mist">
      <div className="container-page max-w-6xl py-8 md:py-12">
        <h1 className="mb-6 text-2xl md:text-3xl">Checkout</h1>
        {offer && /^[0-9a-f-]{36}$/.test(offer)
          ? <CheckoutForm offerId={offer} ownerTest={test === '1'} initialQty={Number(qty) || 1} delivery={process.env.SHIPPING_TIME_TEXT || undefined} />
          : <div className="card"><p>No product selected. <a href="/" className="link">Continue shopping</a></p></div>}
      </div>
    </div>
  );
}
