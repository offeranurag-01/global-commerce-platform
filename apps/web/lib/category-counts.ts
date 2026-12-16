import { CATEGORIES } from '@gacp/core';
import { api } from '@/lib/api';

export type CategoryCount = { slug: string; name: string; total: number; local: number };

/** Every category with its product count (all markets and the visitor's market), busiest first. */
export async function categoryCounts(country?: string): Promise<CategoryCount[]> {
  const r = await api<{ categories: { slug: string; total: number; local: number }[] }>(`/catalog/categories${country ? `?country=${country}` : ''}`, { revalidate: 300 });
  const by = new Map((r?.categories ?? []).map((c) => [c.slug, c]));
  return CATEGORIES.map((c) => ({ slug: c.slug, name: c.name, total: by.get(c.slug)?.total ?? 0, local: by.get(c.slug)?.local ?? 0 }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}
