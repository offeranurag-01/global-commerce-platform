import Link from 'next/link';
import { QuoteAnalyser } from '@/components/divisions/QuoteAnalyser';
import { StatusBadge } from '@/components/divisions/StatusBadge';

export const metadata = { title: 'AI quotation analysis: compare supplier quotes', description: 'Paste 2 to 5 supplier quotations. AI reads them and BuySense shows the best total offer including shipping, tax, delivery time and warranty.', alternates: { canonical: '/rfq/analyse' } };

export default function Analyse() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <p className="flex items-center gap-2 text-sm font-medium text-teal-700"><Link href="/rfq">BuySense RFQ</Link> <StatusBadge status="beta" /></p>
      <h1 className="mt-1 text-3xl">AI quotation analysis</h1>
      <p className="mt-2 max-w-3xl text-ink-600">AI reads each quote into numbers. Then plain arithmetic, shown in full, compares the total cost, delivery time, warranty and payment terms, and picks the best commercial offer. Free; quotes are not stored.</p>
      <div className="mt-6"><QuoteAnalyser /></div>
    </div>
  );
}
