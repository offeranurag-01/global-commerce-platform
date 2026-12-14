/** Server-side API client. Pages render from real API data; failures render honest empty states. */
const API = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
export const SITE_URL = process.env.SITE_URL ?? 'https://buysense.online';
export const BRAND = process.env.BRAND_NAME ?? 'BuySense';

export async function api<T>(path: string, init?: RequestInit & { revalidate?: number }): Promise<T | null> {
  try {
    const headers = new Headers(init?.headers);
    if (process.env.INTERNAL_API_TOKEN) headers.set('x-internal-render', process.env.INTERNAL_API_TOKEN);
    const res = await fetch(`${API}${path}`, { ...init, headers, next: { revalidate: init?.revalidate ?? 60 } });
    if (!res.ok) console.error(`[web] API ${path.split('?')[0]} → HTTP ${res.status}`);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch (e) {
    console.error(`[web] API ${path.split('?')[0]} failed: ${(e as Error).message}`);
    return null;
  }
}

export interface SearchResult { id: string; slug: string; title: string; category: string | null; price: number; currency_code: string; model: string; price_observed_at: string }
export interface Markets { countries: { code: string; name: string; currency_code: string; languages: string[] }[]; categories: { slug: string; name: string }[] }

export function money(amount: number, currency: string) {
  try { return new Intl.NumberFormat('en', { style: 'currency', currency }).format(amount); } catch { return `${currency} ${amount.toFixed(2)}`; }
}
export function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}
