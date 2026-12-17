import type { Metadata } from 'next';
import Link from 'next/link';
import { SupplierPortal } from '@/components/procurement/SupplierPortal';

export const metadata: Metadata = {
  title: 'Become a BuySense supplier',
  description: 'Register your company, get verified, upload your catalogue and quote on real business requests for quotation.',
};

export default function SupplierPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl">Supplier portal</h1>
      <p className="mt-1 max-w-2xl text-sm text-ink-600">
        Sell to business buyers through BuySense RFQ. Register your company, we verify it, and then you can quote on open requests.
        Registering and quoting are free. BuySense earns a commission only on completed orders it arranges, under our <Link href="/supplier/terms" className="underline">supplier terms</Link>.
      </p>
      <ol className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
        <li className="card"><strong>1. Register</strong><p className="mt-1 text-ink-600">Sign in with a BuySense account and tell us about your business.</p></li>
        <li className="card"><strong>2. Get verified</strong><p className="mt-1 text-ink-600">Our team checks your website and business details before you can quote.</p></li>
        <li className="card"><strong>3. Quote</strong><p className="mt-1 text-ink-600">See real buyer requests and send a price, lead time and validity date.</p></li>
      </ol>
      <div className="mt-6"><SupplierPortal /></div>
    </div>
  );
}
