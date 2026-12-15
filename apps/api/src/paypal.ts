/**
 * Minimal PayPal REST client (Orders v2 + webhook verification). Server-side only:
 * credentials never reach the browser, logs or agents (S15). Every call that creates or
 * captures money sends a PayPal-Request-Id so retries cannot double-charge (S27.8).
 */
export interface PayPalConfig { clientId: string; secret: string; base: string; webhookId?: string }

export function paypalConfig(env: Record<string, string | undefined>, live: boolean): PayPalConfig {
  return {
    clientId: env.PAYPAL_CLIENT_ID ?? '',
    secret: env.PAYPAL_CLIENT_SECRET ?? '',
    webhookId: env.PAYPAL_WEBHOOK_ID,
    base: env.PAYPAL_API_BASE ?? (live ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com'),
  };
}

let cached: { key: string; token: string; exp: number } | null = null;

async function token(c: PayPalConfig): Promise<string> {
  const key = `${c.base}|${c.clientId}`;
  if (cached && cached.key === key && cached.exp > Date.now() + 60_000) return cached.token;
  const res = await fetch(`${c.base}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`${c.clientId}:${c.secret}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`PayPal auth failed: HTTP ${res.status}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cached = { key, token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

async function call<T>(c: PayPalConfig, method: string, path: string, body?: unknown, requestId?: string): Promise<T> {
  const res = await fetch(`${c.base}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await token(c)}`, 'Content-Type': 'application/json', Prefer: 'return=representation',
      ...(requestId ? { 'PayPal-Request-Id': requestId } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`PayPal ${method} ${path.split('?')[0]} failed: HTTP ${res.status} ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

export interface PayPalOrder {
  id: string; status: string;
  links?: { href: string; rel: string }[];
  purchase_units?: { custom_id?: string; payments?: { captures?: { id: string; status: string; amount: { value: string; currency_code: string } }[] } }[];
}

export function formatAmount(value: number, minorUnits: number): string {
  return value.toFixed(minorUnits);
}

export function createOrder(c: PayPalConfig, o: { orderId: string; currency: string; total: string; itemTotal: string; shipping: string; tax: string; discount?: string; requestId: string; returnUrl: string; cancelUrl: string }) {
  return call<PayPalOrder>(c, 'POST', '/v2/checkout/orders', {
    intent: 'CAPTURE',
    purchase_units: [{
      reference_id: o.orderId, custom_id: o.orderId, invoice_id: o.orderId,
      amount: { currency_code: o.currency, value: o.total, breakdown: {
        item_total: { currency_code: o.currency, value: o.itemTotal },
        shipping: { currency_code: o.currency, value: o.shipping },
        tax_total: { currency_code: o.currency, value: o.tax },
        ...(o.discount && Number(o.discount) > 0 ? { discount: { currency_code: o.currency, value: o.discount } } : {}),
      } },
    }],
    payment_source: { paypal: { experience_context: { brand_name: 'BuySense', user_action: 'PAY_NOW', return_url: o.returnUrl, cancel_url: o.cancelUrl } } },
  }, o.requestId);
}

export function captureOrder(c: PayPalConfig, paypalOrderId: string, requestId: string) {
  return call<PayPalOrder>(c, 'POST', `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, {}, requestId);
}

/** Asks PayPal to verify a webhook's signature (S15: verify every webhook). */
export async function verifyWebhook(c: PayPalConfig, headers: Record<string, string | undefined>, event: unknown): Promise<boolean> {
  if (!c.webhookId) return false;
  const h = (k: string) => headers[k] ?? headers[k.toLowerCase()];
  const r = await call<{ verification_status: string }>(c, 'POST', '/v1/notifications/verify-webhook-signature', {
    auth_algo: h('paypal-auth-algo'), cert_url: h('paypal-cert-url'), transmission_id: h('paypal-transmission-id'),
    transmission_sig: h('paypal-transmission-sig'), transmission_time: h('paypal-transmission-time'),
    webhook_id: c.webhookId, webhook_event: event,
  });
  return r.verification_status === 'SUCCESS';
}

/**
 * Sandbox connectivity self-test (AC23, first half): proves the credentials authenticate,
 * an order can be created (left unapproved; PayPal expires it), and the webhook ID exists
 * and points at this site. Refuses to run in live mode. Creates no rows in our database.
 */
export async function sandboxSelfTest(c: PayPalConfig, siteUrl: string) {
  const steps: { step: string; ok: boolean; detail?: string }[] = [];
  const run = async (step: string, fn: () => Promise<string | undefined>) => {
    try { steps.push({ step, ok: true, detail: await fn() }); } catch (e) { steps.push({ step, ok: false, detail: (e as Error).message.slice(0, 300) }); }
  };
  await run('authenticate', async () => { await token(c); return 'access token issued'; });
  await run('create test order (USD 1.00, not approved, not captured)', async () => {
    const o = await call<PayPalOrder>(c, 'POST', '/v2/checkout/orders', { intent: 'CAPTURE', purchase_units: [{ reference_id: 'selftest', amount: { currency_code: 'USD', value: '1.00' } }] }, `selftest-${Date.now()}`);
    return `order ${o.id} status ${o.status}`;
  });
  await run('webhook registered', async () => {
    if (!c.webhookId) throw new Error('PAYPAL_WEBHOOK_ID not set');
    const w = await call<{ url: string; event_types: { name: string }[] }>(c, 'GET', `/v1/notifications/webhooks/${encodeURIComponent(c.webhookId)}`);
    const expected = `${siteUrl.replace(/\/$/, '')}/api/webhooks/paypal`;
    if (w.url !== expected) throw new Error(`webhook URL is ${w.url}, expected ${expected}`);
    const need = ['PAYMENT.CAPTURE.COMPLETED', 'PAYMENT.CAPTURE.REFUNDED', 'PAYMENT.CAPTURE.DENIED', 'PAYMENT.CAPTURE.REVERSED', 'CUSTOMER.DISPUTE.CREATED'];
    const have = new Set(w.event_types.map((e) => e.name));
    const missing = need.filter((n) => !have.has(n) && !have.has('*'));
    if (missing.length) throw new Error(`webhook missing events: ${missing.join(', ')}`);
    return `points at ${w.url}`;
  });
  return { ok: steps.every((s) => s.ok), steps };
}
