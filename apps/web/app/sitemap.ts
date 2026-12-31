import type { MetadataRoute } from 'next';
import { SITE_URL, api } from '@/lib/api';
import { CATEGORIES } from '@gacp/core';
import { TOOLS, toolHref } from '@/lib/tools';
import { LEGAL } from '@/lib/legal';
import { GUIDES } from '@/lib/guides';
import { ownProductPages } from '@/lib/own-product-pages';
import { GIFT_COLLECTIONS, NEW_YEAR_COLLECTIONS } from '@/lib/christmas';

export const dynamic = 'force-dynamic'; // data pages render per request (api() caches the data); build-time renders had no API and stayed empty

/** Only eligible pages: static pages, categories, available tools, and products the SEO agent marked indexable (S16.5, AC22). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = (await api<{ slug: string; updated_at: string }[]>('/catalog/sitemap', { revalidate: 900 })) ?? [];
  const companies = (await api<{ companies: { slug: string }[] }>('/companies', { revalidate: 900 }))?.companies ?? [];
  const articles = (await api<{ articles: { slug: string; published_at: string }[] }>('/catalog/articles', { revalidate: 900 }))?.articles ?? [];
  const u = (p: string, lastModified?: string) => ({ url: `${SITE_URL}${p}`, lastModified: lastModified ? new Date(lastModified) : undefined });
  return [
    u('/'), u('/categories'), u('/tools'), u('/assistant'), u('/sell'), u('/guides'), u('/refer'), u('/affiliates'), u('/our-products'), u('/business'), u('/business/assistant'), u('/ai'), u('/ai/budget'), u('/rfq'), u('/rfq/new'), u('/rfq/analyse'), u('/developers'), u('/supplier'), u('/opportunities'), u('/requirements'), u('/offers'), u('/developers/docs'), u('/pricing'), u('/supplier/terms'), u('/watch'), u('/widgets'), u('/extension'), u('/developers/integrations'), u('/ai-tools'), u('/partners'), u('/partners/matestlab'), u('/companies'),
    ...ownProductPages().map((p) => u(`/our-products/${p.slug}`)),
    ...GUIDES.map((g) => u(`/guides/${g.slug}`, g.reviewed)),
    u('/christmas'), ...GIFT_COLLECTIONS.map((g) => u(`/christmas/${g.slug}`)),
    u('/new-year'), ...NEW_YEAR_COLLECTIONS.map((g) => u(`/new-year/${g.slug}`)),
    ...CATEGORIES.map((c) => u(`/categories/${c.slug}`)),
    ...TOOLS.map(toolHref).filter((h): h is string => !!h && h.startsWith('/tools/')).map((h) => u(h)),
    ...Object.keys(LEGAL).map((k) => u(`/legal/${k}`)),
    ...products.map((p) => u(`/p/${p.slug}`, p.updated_at)),
    ...articles.map((a) => u(`/articles/${a.slug}`, a.published_at)),
    ...companies.map((c) => u(`/companies/${c.slug}`)),
  ];
}
