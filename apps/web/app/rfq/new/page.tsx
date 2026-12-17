import Link from 'next/link';
import { RfqForm } from '@/components/divisions/RfqForm';
import { StatusBadge } from '@/components/divisions/StatusBadge';

export const metadata = { title: 'Post a request for quotation (RFQ)', description: 'Tell BuySense what your business needs, how many and by when. Our agents look for it and suppliers can quote. Free for buyers.', alternates: { canonical: '/rfq/new' } };

export default function NewRfq() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <p className="flex items-center gap-2 text-sm font-medium text-teal-700"><Link href="/rfq">BuySense RFQ</Link> <StatusBadge status="beta" /></p>
      <h1 className="mt-1 text-3xl">Post a request for quotation</h1>
      <p className="mt-2 text-ink-600">Our agents check our catalogue every hour and email real matches at or under your price per unit. Our team may also invite suppliers to quote. When you have quotes, compare them with the <Link href="/rfq/analyse" className="text-teal-700 underline">AI quotation analyser</Link>.</p>
      <div className="mt-6"><RfqForm /></div>
    </div>
  );
}
