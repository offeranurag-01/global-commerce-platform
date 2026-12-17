import { api, market, type SearchResult } from '@/lib/api';
import { ProductGrid } from '@/components/ProductGrid';
import { FindForMeForm } from '@/components/FindForMeForm';
import { Pager } from '@/components/Pager';

export const metadata = { title: 'Search', robots: { index: false, follow: true } };

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; maxPrice?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').slice(0, 200);
  const country = await market();
  const max = Number(sp.maxPrice);
  const page = Math.min(500, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const qs = new URLSearchParams({ q, page: String(page), country, ...(max > 0 ? { maxPrice: String(max), diverse: '1' } : {}) });
  const r = await api<{ total: number; results: SearchResult[] }>(`/catalog/search?${qs}`, { revalidate: 0 });
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <h1 className="text-2xl">{q ? <>Results for “{q}”</> : max > 0 ? `Under ${max}` : 'All products'}</h1>
      <p className="mt-1 text-sm text-ink-500">{r ? `${r.total} products` : 'Search is temporarily unavailable.'}{country ? ` · showing offers for ${country}` : ''}</p>
      <div className="mt-6"><ProductGrid items={r?.results ?? []} empty={<>No approved products match “{q}” yet. Our product agent has noted it and is looking for it at partner stores and suppliers.</>} /></div>
      {r && <Pager total={r.total} page={page} href={(n) => `/search?${new URLSearchParams({ ...(q ? { q } : {}), ...(max > 0 ? { maxPrice: String(max) } : {}), ...(n > 1 ? { page: String(n) } : {}) })}`} />}
      {q && r && r.total === 0 && <div className="mt-6 max-w-xl"><FindForMeForm compact initialRequest={q} /></div>}
    </div>
  );
}
