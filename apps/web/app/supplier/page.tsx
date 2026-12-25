import type { Metadata } from 'next';
import Link from 'next/link';
import { SupplierPortal } from '@/components/procurement/SupplierPortal';
import { WhatsAppButton } from '@/components/WhatsAppButton';
import { EngagedView } from '@/components/EngagedView';
import { api } from '@/lib/api';

export const metadata: Metadata = {
  title: 'Register your business free: supplier portal and business page',
  description: 'Register your company free, get verified, get your own business page, see matching buyer requests and quote on them.',
  alternates: { canonical: '/supplier' },
};

export default async function SupplierPage() {
  // D22g: real open requests only (RFQs, open public tenders, buyers asking now); hidden when there are none.
  const open = (await api<{ total: number }>('/supplier/open-requests', { revalidate: 600 }))?.total ?? 0;
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <EngagedView step="supplier_page_engaged" />
      <h1 className="text-2xl">Supplier portal</h1>
      <p className="mt-1 max-w-2xl text-sm text-ink-600">
        Sell to business buyers through BuySense RFQ. Register your company, we verify it, and then you can quote on open requests.
        Registering, quoting and <strong>your own business page</strong> (in the <Link href="/companies" className="underline">business directory</Link>) are free. Within 48 hours of registering we email you the buyer requests and likely buyers we find for what you sell, or tell you honestly that nothing matches yet. BuySense earns a commission only on completed orders it arranges, under our <Link href="/supplier/terms" className="underline">supplier terms</Link>.
      </p>
      {open > 0 && <p className="mt-3 text-sm"><strong>Open buyer requests right now: {open.toLocaleString('en')}</strong> (business RFQs, public tenders and buyers asking now). Register free and tell us what you sell.</p>}
      <ol className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
        <li className="card"><strong>1. Register</strong><p className="mt-1 text-ink-600">Sign in with a BuySense account and tell us about your business.</p></li>
        <li className="card"><strong>2. Get verified</strong><p className="mt-1 text-ink-600">Our team checks your website and business details before you can quote.</p></li>
        <li className="card"><strong>3. Quote</strong><p className="mt-1 text-ink-600">See real buyer requests and send a price, lead time and validity date.</p></li>
      </ol>
      <p className="mt-4 flex flex-wrap items-center gap-3 text-sm text-ink-600">Questions before you register? <WhatsAppButton kind="supply" /></p>
      <div className="mt-6"><SupplierPortal /></div>
    </div>
  );
}
