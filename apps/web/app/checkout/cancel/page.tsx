import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Payment cancelled', robots: { index: false } };
export default function CancelPage() {
  return (
    <div className="mx-auto max-w-lg py-10">
      <h1 className="mb-4 text-3xl">Payment cancelled</h1>
      <p>No payment was taken. You can return to the product and try again whenever you like.</p>
    </div>
  );
}
