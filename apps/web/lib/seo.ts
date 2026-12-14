/** Shared SEO helpers (S16): JSON-LD builders and honest meta descriptions. */
import { SITE_URL, BRAND } from './api';
import { GUIDES, type Guide } from './guides';

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: `${SITE_URL}${it.path}` })),
  };
}

/** Category description built only from the category's own sub-categories; no claims about stock or prices. */
export function categoryDescription(name: string, children: string[]) {
  const list = children.slice(0, 4).join(', ').toLowerCase();
  const d = `Compare ${name.toLowerCase()} on ${BRAND}: ${list} and more, from approved sellers with checked prices and clear affiliate disclosure.`;
  return d.length <= 160 ? d : `${d.slice(0, 157).replace(/\s+\S*$/, '')}…`;
}

export function guidesForCategory(slug: string) { return GUIDES.filter((g) => g.category === slug); }
export function guidesForTool(slug: string) { return GUIDES.filter((g) => g.tools.includes(slug)); }

export function guideLd(g: Guide) {
  const url = `${SITE_URL}/guides/${g.slug}`;
  return [
    { '@context': 'https://schema.org', '@type': 'Article', headline: g.title, description: g.description, url, mainEntityOfPage: url,
      datePublished: g.reviewed, dateModified: g.reviewed, image: `${SITE_URL}/og-image-1200x630.png`,
      author: { '@type': 'Organization', name: `${BRAND} editorial team`, url: `${SITE_URL}/legal/editorial-methodology` },
      publisher: { '@type': 'Organization', name: BRAND, logo: { '@type': 'ImageObject', url: `${SITE_URL}/icon-512.png` } } },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: g.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
    breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Buying guides', path: '/guides' }, { name: g.title, path: `/guides/${g.slug}` }]),
  ];
}

/** Escape JSON for safe embedding in a <script> tag. */
export const ldJson = (x: unknown) => JSON.stringify(x).replace(/</g, '\\u003c');
