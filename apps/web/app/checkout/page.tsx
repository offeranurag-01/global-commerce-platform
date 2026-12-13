import type { Metadata } from 'next';
import { CheckoutForm } from '@/components/CheckoutForm';

export const metadata: Metadata = { title: 'Checkout', robots: { index: false } };

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ offer?: string }> }) {
  const { offer } = await searchParams;
  return (
    <div className="mx-auto max-w-lg py-10">
      <h1 className="mb-6 text-3xl">Checkout</h1>
      {offer && /^[0-9a-f-]{36}$/.test(offer) ? <CheckoutForm offerId={offer} /> : <p>No product selected.</p>}
    </div>
  );
}
