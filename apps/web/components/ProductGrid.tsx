import Link from 'next/link';
import { money, ago, type SearchResult } from '@/lib/api';

export function ProductGrid({ items, empty }: { items: SearchResult[]; empty: React.ReactNode }) {
  if (!items.length) return <div className="card text-ink-600">{empty}</div>;
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((p) => (
        <li key={p.id} className="card flex flex-col">
          <Link href={`/p/${p.slug}`} className="font-medium hover:text-teal-700">{p.title}</Link>
          <p className="mt-auto pt-3 text-lg font-semibold tabular">{money(p.price, p.currency_code)}</p>
          <p className="text-xs text-ink-500">
            {['affiliate', 'software_affiliate'].includes(p.model) ? 'Sold by partner store' : 'Sold by us'} · price checked {ago(p.price_observed_at)}
          </p>
        </li>
      ))}
    </ul>
  );
}
