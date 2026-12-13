import { api, type SearchResult } from '@/lib/api';
import { ProductGrid } from '@/components/ProductGrid';
import { cookies } from 'next/headers';

export const metadata = { title: 'Search', robots: { index: false, follow: true } };

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').slice(0, 200);
  const country = (await cookies()).get('market')?.value;
  const qs = new URLSearchParams({ q, page: sp.page ?? '1' });
  if (country && /^[A-Z]{2}$/.test(country)) qs.set('country', country);
  const r = await api<{ total: number; results: SearchResult[] }>(`/catalog/search?${qs}`, { revalidate: 0 });
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <h1 className="text-2xl">{q ? <>Results for “{q}”</> : 'All products'}</h1>
      <p className="mt-1 text-sm text-ink-500">{r ? `${r.total} products` : 'Search is temporarily unavailable.'}{country ? ` · showing offers for ${country}` : ''}</p>
      <div className="mt-6"><ProductGrid items={r?.results ?? []} empty={<>No approved products match “{q}” yet. We only list products from authorised partners with checked prices.</>} /></div>
    </div>
  );
}
