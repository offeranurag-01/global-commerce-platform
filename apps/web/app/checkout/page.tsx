import type { Metadata } from 'next';
import { CheckoutForm } from '@/components/CheckoutForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Checkout', robots: { index: false } };

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ offer?: string; test?: string }> }) {
  const { offer, test } = await searchParams;
  return (
    <div className="mx-auto max-w-lg py-10">
      <h1 className="mb-6 text-3xl">Checkout</h1>
      {offer && /^[0-9a-f-]{36}$/.test(offer) ? <CheckoutForm offerId={offer} ownerTest={test === '1'} /> : <p>No product selected.</p>}
      <p className="mt-6 text-sm text-ink-600">
        {process.env.SHIPPING_TIME_TEXT ? <>Delivery time: {process.env.SHIPPING_TIME_TEXT}. </> : null}
        Tracking is emailed when your order ships. See our <a className="underline" href="/legal/shipping">shipping</a> and <a className="underline" href="/legal/returns">return and refund</a> policies.
      </p>
    </div>
  );
}
