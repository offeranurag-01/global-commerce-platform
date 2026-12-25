/** Small fetch helpers for the supplier portal and buyer RFQ pages (same-origin cookies, readable errors). */
import { formFetch, formErrorMessage } from '@/lib/form-errors';

export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await formFetch(`/api/${path}`, {
    method: init?.method ?? (init?.body !== undefined ? 'POST' : 'GET'), credentials: 'same-origin', cache: 'no-store',
    headers: init?.body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(formErrorMessage(res.status, data), res.status);
  }
  return data as T;
}

export const money = (n: number, c: string) => { try { return new Intl.NumberFormat('en', { style: 'currency', currency: c }).format(n); } catch { return `${c} ${n.toFixed(2)}`; } };
export const day = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
