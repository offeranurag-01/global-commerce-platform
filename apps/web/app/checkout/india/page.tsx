import type { Metadata } from 'next';
import { IndiaCheckoutForm } from '@/components/IndiaCheckoutForm';

export const metadata: Metadata = { title: 'Checkout, India', robots: { index: false } };

/** India checkout for our own jars and plants (Cashfree). The item and quantity come from the product page's Buy now. */
export default async function IndiaCheckoutPage({ searchParams }: { searchParams: Promise<{ item?: string; qty?: string }> }) {
  const { item, qty } = await searchParams;
  const quantity = Math.min(20, Math.max(1, Math.floor(Number(qty) || 1)));
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="mb-6 text-3xl">Checkout</h1>
      {item && /^[a-z0-9-]{2,80}$/.test(item) ? <IndiaCheckoutForm itemId={item} quantity={quantity} /> : <p>Missing product. Please start from the product page.</p>}
    </div>
  );
}
