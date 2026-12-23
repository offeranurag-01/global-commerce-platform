import { api } from '@/lib/api';
import { needsProxy } from '../../google-merchant.xml/image';

// Copy of a feed item's photo, for image hosts Googlebot can't read. Only the photo the feed already lists for that
// product, only from the proxied hosts, only images up to 8 MB: never an open proxy.
export const dynamic = 'force-dynamic';
const MAX_BYTES = 8 * 1024 * 1024;

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response('Not found', { status: 404 });
  const items = (await api<{ items: { id: string; image: string }[] }>('/catalog/merchant-feed', { revalidate: 3600 }))?.items ?? [];
  const src = items.find((x) => x.id === id)?.image;
  if (!src || !needsProxy(src)) return new Response('Not found', { status: 404 });
  const r = await fetch(src, { redirect: 'follow', signal: AbortSignal.timeout(15000) }).catch(() => null);
  const type = r?.headers.get('content-type') ?? '';
  if (!r?.ok || !/^image\/(jpeg|png|webp|gif)/i.test(type)) return new Response('Image unavailable', { status: 502 });
  const bytes = await r.arrayBuffer();
  if (bytes.byteLength > MAX_BYTES) return new Response('Image too large', { status: 502 });
  return new Response(bytes, { headers: { 'content-type': type, 'cache-control': 'public, max-age=86400' } });
}
