import { api, SITE_URL, BRAND } from '@/lib/api';
import { indiaFeedItems, parseOnly } from '@/lib/india-feed';

// India feed for our own plants and jars (25 Dec 2026). Separate from the US feed. Empty until India checkout is live AND the owner's
// GST and delivery settings are in lib/india-feed.ts AND MERCHANT_IN_FEED_ITEMS names the items to list (start with 2-3).
export const dynamic = 'force-dynamic';

const esc = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function GET() {
  const gate = await api<{ available: boolean; mode: string | null }>('/checkout/availability/IN', { revalidate: 3600 });
  const items = gate?.available && gate.mode === 'live' ? indiaFeedItems(SITE_URL, parseOnly(process.env.MERCHANT_IN_FEED_ITEMS)) : [];
  const body = items.map((p) => `<item>
<g:id>${esc(p.id)}</g:id>
<g:title>${esc(p.title.slice(0, 150))}</g:title>
<g:description>${esc(p.description)}</g:description>
<g:link>${esc(p.link)}</g:link>
<g:image_link>${esc(p.image)}</g:image_link>
<g:availability>in_stock</g:availability>
<g:price>${p.priceInr.toFixed(2)} INR</g:price>
<g:shipping><g:country>IN</g:country><g:price>${p.deliveryInr.toFixed(2)} INR</g:price></g:shipping>
<g:condition>new</g:condition>
<g:brand>${esc(BRAND)}</g:brand>
<g:identifier_exists>no</g:identifier_exists>
<g:google_product_category>${esc(p.category)}</g:google_product_category>
</item>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>${esc(`${BRAND} India`)}</title>
<link>${esc(SITE_URL)}</link>
<description>${esc(`${BRAND} plants and powder jars sold and sent by us within India`)}</description>
${body}
</channel>
</rss>`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600', 'x-item-count': String(items.length) } });
}
