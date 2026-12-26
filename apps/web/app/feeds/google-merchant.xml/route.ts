import { api, SITE_URL, BRAND } from '@/lib/api';
import { cleanFeedTitle, feedDescription, hasUnprovenClaim } from '@gacp/core';
import { PRODUCT_SUMMARIES } from '@/lib/product-summaries';
import { feedImageUrl } from './image';

// Google Merchant Center free listings feed (RSS 2.0 with the g: namespace). Rebuilt at most once an hour.
export const dynamic = 'force-dynamic'; // data pages render per request (api() caches the data); build-time renders had no API and stayed empty

type Item = { id: string; slug: string; title: string; description: string | null; brand: string | null; category: string | null; price: number; currency_code: string; shipping: number; image: string };
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function GET() {
  // Only list items a US shopper can actually buy here: if US checkout is closed or still on PayPal sandbox, the feed is empty rather than misleading.
  const gate = await api<{ available: boolean; mode: string | null }>('/checkout/availability/US', { revalidate: 3600 });
  const all = gate?.available && gate.mode === 'live' ? (await api<{ items: Item[] }>('/catalog/merchant-feed', { revalidate: 3600 }))?.items ?? [] : [];
  // Merchant Center "Misrepresentation" (25 Dec 2026): a title that makes a claim we cannot prove (UV protection, "non-toxic",
  // "high quality") keeps the item out of the feed; every description is our own summary or the cleaned text without claims.
  const items = all.filter((p) => !hasUnprovenClaim(p.title));
  const body = items.map((p) => {
    const desc = PRODUCT_SUMMARIES[p.id]?.paragraphs.join(' ') ?? feedDescription(p.description, cleanFeedTitle(p.title, 150));
    return `<item>
<g:id>${esc(p.id)}</g:id>
<g:title>${esc(cleanFeedTitle(p.title, 150))}</g:title>
<g:description>${esc(desc)}</g:description>
<g:link>${esc(`${SITE_URL}/p/${p.slug}`)}</g:link>
<g:image_link>${esc(feedImageUrl(p.id, p.image))}</g:image_link>
<g:availability>in_stock</g:availability>
<g:price>${p.price.toFixed(2)} ${p.currency_code}</g:price>
<g:shipping><g:country>US</g:country><g:price>${p.shipping.toFixed(2)} ${p.currency_code}</g:price></g:shipping>
<g:condition>new</g:condition>
${p.brand ? `<g:brand>${esc(p.brand)}</g:brand>` : '<g:identifier_exists>no</g:identifier_exists>'}
${p.category ? `<g:product_type>${esc(p.category)}</g:product_type>` : ''}
</item>`;
  }).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>${esc(BRAND)}</title>
<link>${esc(SITE_URL)}</link>
<description>${esc(`${BRAND} products sold and shipped by us to the United States`)}</description>
${body}
</channel>
</rss>`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600', 'x-item-count': String(items.length) } });
}
