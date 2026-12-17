import { CATEGORIES } from '@gacp/core';
import { SITE_URL, BRAND } from '@/lib/api';
import { GUIDES } from '@/lib/guides';
import { GIFT_COLLECTIONS, CHRISTMAS_YEAR, NEW_YEAR_COLLECTIONS, NEW_YEAR } from '@/lib/christmas';
import { TOOLS, toolHref } from '@/lib/tools';
import { LEGAL } from '@/lib/legal';

export const dynamic = 'force-dynamic'; // data pages render per request (api() caches the data); build-time renders had no API and stayed empty

/** llms.txt (https://llmstxt.org): a plain map of the site for AI assistants and answer engines (S16, AI visibility). */
export function GET() {
  const tools = TOOLS.filter((t) => toolHref(t)?.startsWith('/tools/'));
  const body = [
    `# ${BRAND}`,
    '',
    `> ${BRAND} is a worldwide product discovery and price comparison site with free shopping calculators and plain-English buying guides. Offers come from approved partner programmes and sellers; every price shows when it was last checked. Some links are affiliate links, disclosed on every page, and commission never affects rankings.`,
    '',
    `Operated from India, serving shoppers in all markets. Contact: ${SITE_URL}/legal/contact`,
    '',
    '## Buying guides',
    ...GUIDES.map((g) => `- [${g.title}](${SITE_URL}/guides/${g.slug}): ${g.description}`),
    '',
    `## Christmas gift guide ${CHRISTMAS_YEAR} (US)`,
    `- [Christmas gift guide ${CHRISTMAS_YEAR}](${SITE_URL}/christmas): gift ideas by budget and interest from approved US sellers`,
    ...GIFT_COLLECTIONS.map((g) => `- [${g.title}](${SITE_URL}/christmas/${g.slug}): ${g.description}`),
    '',
    `## New Year ${NEW_YEAR}`,
    ...NEW_YEAR_COLLECTIONS.map((g) => `- [${g.title}](${SITE_URL}/new-year/${g.slug}): ${g.description}`),
    '',
    '## Free tools',
    ...tools.map((t) => `- [${t.name}](${SITE_URL}${toolHref(t)}): ${t.blurb}`),
    '',
    '## For business buyers',
    `- [Supplier quote comparison](${SITE_URL}/rfq/analyse): paste 2-5 supplier quotes and see the total landed cost of each (unit price, shipping, duties, fees) and the best offer; free, quotes are not stored`,
    `- [Request quotes (RFQ)](${SITE_URL}/rfq/new): describe what you need and compare supplier quotes`,
    '',
    '## Categories',
    ...CATEGORIES.map((c) => `- [${c.name}](${SITE_URL}/categories/${c.slug}): ${c.children.slice(0, 6).join(', ')}`),
    '',
    '## Policies',
    ...['about', 'editorial-methodology', 'affiliate-disclosure', 'responsible-ai', 'privacy', 'terms'].filter((k) => LEGAL[k]).map((k) => `- [${LEGAL[k]!.title}](${SITE_URL}/legal/${k})`),
    '',
  ].join('\n');
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
