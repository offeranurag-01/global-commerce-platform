import type { Metadata } from 'next';
import { IndiaOrderStatus } from '@/components/IndiaOrderStatus';

export const metadata: Metadata = { title: 'Payment', robots: { index: false } };

export default async function IndiaReturnPage({ searchParams }: { searchParams: Promise<{ order_id?: string }> }) {
  const { order_id } = await searchParams;
  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <h1 className="mb-4 text-3xl">Payment</h1>
      {order_id && /^[A-Za-z0-9_-]{3,45}$/.test(order_id) ? <IndiaOrderStatus orderRef={order_id} /> : <p>Missing order reference.</p>}
    </div>
  );
}
