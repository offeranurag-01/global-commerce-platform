import type { Metadata } from 'next';
import { BuyerRfqs } from '@/components/procurement/BuyerRfqs';

export const metadata: Metadata = { title: 'My requests for quotation', robots: { index: false, follow: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="mb-1 text-2xl">My requests for quotation</h1>
      <p className="mb-6 text-sm text-ink-600">Quotes from verified suppliers, compared by total cost (price × quantity + shipping + tax + fees).</p>
      <BuyerRfqs />
    </div>
  );
}
