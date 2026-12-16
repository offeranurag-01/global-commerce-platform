import Link from 'next/link';
import { money, ago, type SearchResult } from '@/lib/api';

export function ProductGrid({ items, empty, market }: { items: SearchResult[]; empty: React.ReactNode; market?: string }) {
  if (!items.length) return <div className="card text-ink-600">{empty}</div>;
  return (
    <ul className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
      {items.map((p) => (
        <li key={p.id} className="card flex flex-col">
          <Link href={`/p/${p.slug}`} className="mb-3 block aspect-square overflow-hidden rounded-lg bg-ink-50" tabIndex={-1} aria-hidden="true">
            {p.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain" />
              : <span className="flex h-full items-center justify-center text-xs text-ink-400">No image from the seller</span>}
          </Link>
          <Link href={`/p/${p.slug}`} className="font-medium hover:text-teal-700">{p.title}</Link>
          <p className="mt-auto pt-3 text-lg font-semibold tabular">{money(p.price, p.currency_code)}</p>
          <p className="text-xs text-ink-500">
            {['affiliate', 'software_affiliate'].includes(p.model) ? 'Sold by partner store' : 'Sold by us'}{market && p.country_code && p.country_code !== market ? ` in ${p.country_code} (check it delivers to you)` : ''} · price checked {ago(p.price_observed_at)}
          </p>
        </li>
      ))}
    </ul>
  );
}
