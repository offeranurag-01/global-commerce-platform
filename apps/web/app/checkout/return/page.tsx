import type { Metadata } from 'next';
import { CaptureStatus } from '@/components/CaptureStatus';

export const metadata: Metadata = { title: 'Payment', robots: { index: false } };

export default async function ReturnPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order } = await searchParams;
  return (
    <div className="mx-auto max-w-lg py-10">
      <h1 className="mb-4 text-3xl">Payment</h1>
      {order && /^[0-9a-f-]{36}$/.test(order) ? <CaptureStatus orderId={order} /> : <p>Missing order reference.</p>}
    </div>
  );
}
