import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { OpportunityForm } from '@/components/OpportunityForm';

export const metadata: Metadata = {
  title: 'Purchasing opportunity newsletter: open buying needs by email',
  description: 'Free newsletter with open buying needs for goods and services from several countries and trades. At most one email a day, stop with one click.',
  alternates: { canonical: '/opportunities' },
};

export default function OpportunitiesPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl">Open buying needs, by email</h1>
      <p className="mt-2 text-ink-600">A free newsletter for makers, wholesalers, exporters and service firms. Each issue lists what companies and public buyers are asking for now, in different countries and trades.</p>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-ink-600">
        <li>Each line shows the item or service and the country, and the quantity and closing date where the buyer gives them.</li>
        <li>We read every line again at its source on the day it goes out. On a day with nothing fresh, we send nothing.</li>
        <li>Tenders are marked as such, and you bid for them with the buyer directly. For any other request, send your offer to BuySense and we take it to the buyer.</li>
        <li>It is information, not a promise of an order.</li>
      </ul>
      <div className="mt-6"><Suspense fallback={null}><OpportunityForm /></Suspense></div>
      <p className="mt-4 text-sm text-ink-600">This list is separate from our weekly shopping picks. See our <Link href="/legal/privacy" className="underline">privacy policy</Link>. Want requests matched to what you sell? <Link href="/supplier" className="underline">Register your business free</Link>.</p>
    </div>
  );
}
