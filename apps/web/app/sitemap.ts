import type { MetadataRoute } from 'next';
import { SITE_URL, api } from '@/lib/api';
import { CATEGORIES } from '@gacp/core';
import { TOOLS, toolHref } from '@/lib/tools';
import { LEGAL } from '@/lib/legal';
import { GUIDES } from '@/lib/guides';

export const revalidate = 3600;

/** Only eligible pages: static pages, categories, available tools, and products the SEO agent marked indexable (S16.5, AC22). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = (await api<{ slug: string; updated_at: string }[]>('/catalog/sitemap', { revalidate: 3600 })) ?? [];
  const u = (p: string, lastModified?: string) => ({ url: `${SITE_URL}${p}`, lastModified: lastModified ? new Date(lastModified) : undefined });
  return [
    u('/'), u('/categories'), u('/tools'), u('/assistant'), u('/guides'),
    ...GUIDES.map((g) => u(`/guides/${g.slug}`, g.reviewed)),
    ...CATEGORIES.map((c) => u(`/categories/${c.slug}`)),
    ...TOOLS.map(toolHref).filter((h): h is string => !!h && h.startsWith('/tools/')).map((h) => u(h)),
    ...Object.keys(LEGAL).map((k) => u(`/legal/${k}`)),
    ...products.map((p) => u(`/p/${p.slug}`, p.updated_at)),
  ];
}
