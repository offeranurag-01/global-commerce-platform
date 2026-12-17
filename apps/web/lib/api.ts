/** Server-side API client. Pages render from real API data; failures render honest empty states. */
// Read per call: the server sets API_INTERNAL_URL once its internal listener is up.
const apiBase = () => process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
export const SITE_URL = process.env.SITE_URL ?? 'https://buysense.online';
export const BRAND = process.env.BRAND_NAME ?? 'BuySense';

/** Last server-render API failures, readable by Admin → diagnostics (same process). No secrets: path, status, error text only. */
type SsrFailure = { at: string; path: string; status?: number; error?: string; base: string };
const failures = ((globalThis as { __ssrApiFailures?: SsrFailure[] }).__ssrApiFailures ??= []);
const note = (f: Omit<SsrFailure, 'at' | 'base'>) => { failures.unshift({ at: new Date().toISOString(), base: apiBase().replace(/\/\/[^@/]*@/, '//'), ...f }); failures.length = Math.min(failures.length, 50); };

export async function api<T>(path: string, init?: RequestInit & { revalidate?: number }): Promise<T | null> {
  const once = async (fresh: boolean) => {
    const headers = new Headers(init?.headers);
    if (process.env.INTERNAL_API_TOKEN) headers.set('x-internal-render', process.env.INTERNAL_API_TOKEN);
    return fetch(`${apiBase()}${path}`, fresh ? { ...init, headers, cache: 'no-store' } : { ...init, headers, next: { revalidate: init?.revalidate ?? 60 } });
  };
  try {
    let res = await once(false);
    // A cached failure (e.g. a 404 from before the product went live) must not outlive the fix: ask again, uncached.
    if (!res.ok) res = await once(true);
    if (!res.ok) { console.error(`[web] API ${path.split('?')[0]} → HTTP ${res.status}`); note({ path: path.split('?')[0]!, status: res.status }); return null; }
    return (await res.json()) as T;
  } catch (e) {
    console.error(`[web] API ${path.split('?')[0]} failed: ${(e as Error).message}`);
    note({ path: path.split('?')[0]!, error: String((e as Error).message).slice(0, 300) });
    return null;
  }
}

export interface SearchResult { id: string; slug: string; title: string; category: string | null; price: number; currency_code: string; model: string; price_observed_at: string; image?: string | null; country_code?: string; availability?: string | null; delivery_info?: string | null; options?: number }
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

/** The visitor's chosen market (cookie from the selector). Default US, which is what the selector shows before a choice. */
export async function market(): Promise<string> {
  const { cookies } = await import('next/headers');
  const c = (await cookies()).get('market')?.value;
  return c && /^[A-Z]{2}$/.test(c) ? c : (process.env.DEFAULT_MARKET ?? 'US');
}
