import { api, type SearchResult } from './api';
import { CHRISTMAS_MARKET, type GiftCollection } from './christmas';

/** Live catalogue products for a collection: US offers only, de-duplicated, cheapest first. */
export async function collectionProducts(g: GiftCollection, limit = 24): Promise<SearchResult[]> {
  const lists = await Promise.all(g.sources.map((s) => {
    const qs = new URLSearchParams({ country: CHRISTMAS_MARKET });
    if (s.category) qs.set('category', s.category);
    if (s.maxPrice) qs.set('maxPrice', String(s.maxPrice));
    return api<{ results: SearchResult[] }>(`/catalog/search?${qs}`, { revalidate: 900 });
  }));
  const seen = new Set<string>();
  const out: SearchResult[] = [];
  for (const l of lists) for (const p of l?.results ?? []) if (!seen.has(p.id)) { seen.add(p.id); out.push(p); }
  return out.sort((a, b) => a.price - b.price).slice(0, limit);
}
