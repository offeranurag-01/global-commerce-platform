/**
 * Minimal Cashfree Payment Gateway client (PG API, x-api-version 2026-01-01) for the India checkout of our own products.
 * Server-side only: the App ID and Secret Key are read from the environment (set by the owner in Hostinger) and never reach
 * the browser, logs or agents. The browser only gets the payment_session_id that Cashfree returns for one order.
 *
 * Switch (CASHFREE_CHECKOUT): off (default) | admin (only the signed-in owner with MFA, for the first real test payment) | on.
 * CASHFREE_ENV: sandbox (default) | production. "on" needs production: shoppers can't pay in sandbox.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export type CashfreeSwitch = 'off' | 'admin' | 'on';
export interface CashfreeConfig { mode: CashfreeSwitch; env: 'sandbox' | 'production'; appId: string; secret: string; base: string; problem: string | null }

export const CASHFREE_API_VERSION = '2026-01-01';

export function cashfreeConfig(env: Record<string, string | undefined>): CashfreeConfig {
  const raw = (env.CASHFREE_CHECKOUT ?? 'off').trim().toLowerCase();
  const mode: CashfreeSwitch = raw === 'on' || raw === 'admin' ? raw : 'off';
  const cfEnv = env.CASHFREE_ENV?.trim().toLowerCase() === 'production' ? 'production' : 'sandbox';
  const appId = env.CASHFREE_APP_ID?.trim() ?? '';
  const secret = env.CASHFREE_SECRET_KEY?.trim() ?? '';
  let problem: string | null = null;
  if (mode === 'off') problem = 'India online payment is switched off (CASHFREE_CHECKOUT is off)';
  else if (!appId || !secret) problem = 'Cashfree keys are not set (CASHFREE_APP_ID, CASHFREE_SECRET_KEY)';
  else if (mode === 'on' && cfEnv !== 'production') problem = 'Cashfree is in sandbox (test) mode: shoppers cannot pay until CASHFREE_ENV=production';
  return {
    mode, env: cfEnv, appId, secret, problem,
    base: env.CASHFREE_API_BASE ?? (cfEnv === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg'),
  };
}

function headers(c: CashfreeConfig, extra: Record<string, string> = {}) {
  return { 'Content-Type': 'application/json', Accept: 'application/json', 'x-api-version': CASHFREE_API_VERSION, 'x-client-id': c.appId, 'x-client-secret': c.secret, ...extra };
}

export interface CfOrder { cf_order_id?: string | number; order_id: string; order_amount: number; order_currency: string; order_status: string; payment_session_id?: string }

export interface CfCreate {
  orderId: string; amount: number; customerId: string; phone: string; name: string; email: string;
  returnUrl: string; notifyUrl: string; note: string; idempotencyKey: string;
}

/** Create Order. The idempotency key makes a retry return the same order instead of a second one. */
export async function cfCreateOrder(c: CashfreeConfig, o: CfCreate): Promise<CfOrder> {
  const res = await fetch(`${c.base}/orders`, {
    method: 'POST',
    headers: headers(c, { 'x-idempotency-key': o.idempotencyKey }),
    body: JSON.stringify({
      order_id: o.orderId, order_amount: o.amount, order_currency: 'INR', order_note: o.note.slice(0, 200),
      customer_details: { customer_id: o.customerId, customer_phone: o.phone, customer_name: o.name, customer_email: o.email },
      order_meta: { return_url: o.returnUrl, notify_url: o.notifyUrl },
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const j = (await res.json().catch(() => ({}))) as CfOrder & { message?: string };
  // Cashfree's message describes the request (e.g. a bad phone number); it carries no key.
  if (!res.ok) throw new Error(`Cashfree create order failed: HTTP ${res.status}${j.message ? `, ${String(j.message).slice(0, 160)}` : ''}`);
  return j;
}

/** Get Order: the only source we trust for "paid". */
export async function cfGetOrder(c: CashfreeConfig, orderId: string): Promise<CfOrder> {
  const res = await fetch(`${c.base}/orders/${encodeURIComponent(orderId)}`, { headers: headers(c), signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Cashfree get order failed: HTTP ${res.status}`);
  return (await res.json()) as CfOrder;
}

export interface CfPayment { cf_payment_id?: string | number; payment_status?: string; payment_amount?: number; is_captured?: boolean }

export async function cfGetPayments(c: CashfreeConfig, orderId: string): Promise<CfPayment[]> {
  const res = await fetch(`${c.base}/orders/${encodeURIComponent(orderId)}/payments`, { headers: headers(c), signal: AbortSignal.timeout(15_000) });
  if (!res.ok) return [];
  const j = await res.json().catch(() => []);
  return Array.isArray(j) ? (j as CfPayment[]) : [];
}

/**
 * Webhook signature: base64(HMAC-SHA256(secret, timestamp + rawBody)), sent as x-webhook-signature with x-webhook-timestamp.
 * Must be checked on the raw bytes Cashfree sent. Rejects timestamps more than 10 minutes away (replays).
 */
export function cfVerifyWebhook(secret: string, rawBody: Buffer | string, timestamp: string | undefined, signature: string | undefined, now = Date.now()): boolean {
  if (!secret || !timestamp || !signature) return false;
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) return false;
  const tsMs = tsNum < 1e12 ? tsNum * 1000 : tsNum;
  if (Math.abs(now - tsMs) > 10 * 60_000) return false;
  const body = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
  const expected = createHmac('sha256', secret).update(timestamp + body).digest('base64');
  const a = Buffer.from(expected); const b = Buffer.from(signature.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Paid only when Cashfree says PAID for exactly our amount in INR. */
export function cfIsPaidFor(o: Pick<CfOrder, 'order_status' | 'order_amount' | 'order_currency'>, expectedInr: number): boolean {
  return o.order_status === 'PAID' && o.order_currency === 'INR' && Math.abs(Number(o.order_amount) - expectedInr) < 0.005;
}
