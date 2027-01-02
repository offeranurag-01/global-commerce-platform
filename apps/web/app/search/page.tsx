import { api, market, type SearchResult } from '@/lib/api';
import { ProductGrid } from '@/components/ProductGrid';
import { FindForMeForm } from '@/components/FindForMeForm';
import { Pager } from '@/components/Pager';
import Link from 'next/link';
import { partnersForQuery } from '@/lib/partners';
import { isBusinessNeed } from '@gacp/core';

export const metadata = { title: 'Search', robots: { index: false, follow: true } };

/** Below this many products the shop probably does not sell it, so the business request is offered too. */
const FEW_RESULTS = 10;

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; maxPrice?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').slice(0, 200);
  const country = await market();
  const max = Number(sp.maxPrice);
  const page = Math.min(500, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const qs = new URLSearchParams({ q, page: String(page), country, ...(max > 0 ? { maxPrice: String(max), diverse: '1' } : {}) });
  const r = await api<{ total: number; results: SearchResult[] }>(`/catalog/search?${qs}`, { revalidate: 0 });
  const partners = q ? partnersForQuery(q) : [];
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <h1 className="text-2xl">{q ? <>Results for “{q}”</> : max > 0 ? `Under ${max}` : 'All products'}</h1>
      <p className="mt-1 text-sm text-ink-500">{r ? `${r.total} products` : 'Search is temporarily unavailable.'}{country ? ` · showing offers for ${country}` : ''}</p>
      {/* 27 Dec 2026: a trade-size search ("500 LED bulbs for a hotel") is offered the purchasing assistant; the products stay. */}
      {/* 2 Jan 2027: also when the shop has little or nothing for it ("steel pipes", "cement", any country without shop items). */}
      {q && (isBusinessNeed(q) || (r != null && r.total < FEW_RESULTS)) && (
        <Link href={`/business/assistant?q=${encodeURIComponent(q)}`} className="card-link mt-6 flex max-w-xl flex-col">
          <span className="font-semibold">Buying this for a business?</span>
          <span className="mt-1 text-sm text-ink-600">Our free purchasing assistant turns it into a request that suppliers can quote on.</span>
        </Link>
      )}
      {partners.map((p) => (
        <Link key={p.slug} href={`/partners/${p.slug}`} className="card-link mt-6 flex max-w-xl flex-col">
          <span className="text-xs font-semibold uppercase tracking-wider text-teal-700">BuySense partner · {p.tagline}</span>
          <span className="mt-1 font-semibold">{p.name}</span>
          <span className="mt-1 text-sm text-ink-600">{p.services.map((s) => s.title).join(', ')}. See services and request a quote.</span>
        </Link>
      ))}
      {/* Owner OK 22 Dec (idea 1): a search with no results becomes a "we'll find it for you in 24 hours" request, shown first. */}
      {q && r && r.total === 0 && <div className="mt-6 max-w-xl"><FindForMeForm compact source="empty_search" initialRequest={q} /></div>}
      <div className="mt-6"><ProductGrid items={r?.results ?? []} empty={partners.length ? <>No products match “{q}”; the partner above offers it as a service.</> : <>No products in our catalogue match “{q}” yet.</>} /></div>
      {r && <Pager total={r.total} page={page} href={(n) => `/search?${new URLSearchParams({ ...(q ? { q } : {}), ...(max > 0 ? { maxPrice: String(max) } : {}), ...(n > 1 ? { page: String(n) } : {}) })}`} />}
    </div>
  );
}
