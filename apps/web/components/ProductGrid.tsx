import Link from 'next/link';
import { cleanTitle } from '@gacp/core';
import { money, ago, type SearchResult } from '@/lib/api';
import { Icon } from '@/components/ui/Icon';

const SOLD_BY_PARTNER = ['affiliate', 'software_affiliate', 'lead_gen'];

/** Product card (design system): photo on soft grey, cleaned title, checked price, who sells it, stock/delivery when known. */
export function ProductCard({ p, market }: { p: SearchResult; market?: string }) {
  const partner = SOLD_BY_PARTNER.includes(p.model);
  const abroad = market && p.country_code && p.country_code !== market;
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-xl border border-line bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
      <div className="relative aspect-square overflow-hidden bg-mist">
        {p.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-contain p-3 mix-blend-multiply transition duration-300 group-hover:scale-[1.03]" />
          : <span className="flex h-full items-center justify-center px-4 text-center text-xs text-ink-400">No photo from the seller</span>}
        {p.availability === 'in_stock' && <span className="badge absolute left-2 top-2 bg-white/95 text-teal-800 shadow-sm"><span className="h-1.5 w-1.5 rounded-full bg-teal-500" aria-hidden="true" />In stock</span>}
      </div>
      <div className="flex flex-1 flex-col p-3.5">
        <h3 className="font-sans text-sm font-medium leading-snug text-ink-900">
          <Link href={`/p/${p.slug}`} className="line-clamp-2 after:absolute after:inset-0 hover:text-teal-800">{cleanTitle(p.title, 70)}</Link>
        </h3>
        <p className="mt-auto pt-3 text-lg font-bold tabular text-ink-900">{(p.options ?? 1) > 1 && <span className="text-sm font-medium text-ink-500">From </span>}{money(p.price, p.currency_code)}</p>
        {(p.options ?? 1) > 1 && <p className="text-xs text-teal-700">{p.options} sizes / options</p>}
        <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-500">
          <Icon name={partner ? 'store' : 'truck'} size={14} className="text-ink-400" />
          <span>{partner ? 'Partner store' : 'Sold by BuySense'}{abroad ? ` · ${p.country_code} store` : ''} · checked {ago(p.price_observed_at)}</span>
        </p>
      </div>
    </li>
  );
}

export function ProductGrid({ items, empty, market, cols = 4 }: { items: SearchResult[]; empty: React.ReactNode; market?: string; cols?: 4 | 5 }) {
  if (!items.length) return empty ? <div className="panel text-sm text-ink-600">{empty}</div> : null;
  return (
    <ul className={`grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 ${cols === 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
      {items.map((p) => <ProductCard key={p.id} p={p} market={market} />)}
    </ul>
  );
}
