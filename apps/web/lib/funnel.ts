/** Cookie-free funnel count (no identifier stored): see POST /api/funnel/:step. */
export function countStep(step: 'buy_now_click' | 'checkout_open' | 'checkout_blocked' | 'whatsapp_click', country: string) {
  try {
    void fetch(`/api/funnel/${step}`, { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true, body: JSON.stringify(/^[A-Z]{2}$/.test(country) ? { country } : {}) }).catch(() => undefined);
  } catch { /* counting never blocks the shopper */ }
}

export function marketCountry(): string {
  const m = typeof document !== 'undefined' ? document.cookie.match(/(?:^|; )market=([A-Z]{2})/) : null;
  return m ? m[1]! : 'US';
}
