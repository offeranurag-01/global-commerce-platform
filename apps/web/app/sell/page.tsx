import Link from 'next/link';
import { ListingWriter } from '@/components/ListingWriter';
import { SellerApplyForm } from '@/components/SellerApplyForm';
import { BRAND } from '@/lib/api';

export const metadata = { title: 'Sell with an AI sales assistant', description: `Small businesses: write better product listings with a free AI writer, and apply to sell to ${BRAND} shoppers worldwide.`, alternates: { canonical: '/sell' }, robots: { index: true, follow: true } };

const FEATURES: { name: string; text: string; status: 'live' | 'soon' }[] = [
  { name: 'AI listing writer', text: 'Turn your product facts into a clear title, key points and description in seconds.', status: 'live' },
  { name: 'Shopper demand', text: `When ${BRAND} shoppers search for something we don’t stock, our product agent looks for sellers and suppliers who have it.`, status: 'live' },
  { name: 'Product catalogue on BuySense', text: 'Approved sellers get their products compared next to other stores, ranked by value, never by commission.', status: 'soon' },
  { name: 'AI customer support and sales chat', text: 'Answers buyer questions about your products from your own listing facts.', status: 'soon' },
];

export default function Sell() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl">An AI sales assistant for every seller</h1>
      <p className="mt-2 max-w-3xl text-ink-600">{BRAND} helps small businesses reach shoppers who are comparing before they buy. Start with the free AI listing writer below, then apply to sell. Our team reviews every seller before any product goes live.</p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {FEATURES.map((f) => (
          <li key={f.name} className="card">
            <p className="flex items-center gap-2 font-semibold">{f.name}<span className={`rounded-full px-2 py-0.5 text-xs font-medium ${f.status === 'live' ? 'bg-teal-50 text-teal-700' : 'bg-ink-50 text-ink-500'}`}>{f.status === 'live' ? 'Available now' : 'In development'}</span></p>
            <p className="mt-1 text-sm text-ink-600">{f.text}</p>
          </li>
        ))}
      </ul>
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <ListingWriter />
        <SellerApplyForm />
      </div>
      <p className="mt-6 text-sm text-ink-500">Shopping instead? Try the <Link href="/assistant" className="text-teal-700 underline">AI shopping assistant</Link>.</p>
    </div>
  );
}
