import { SERVED_COUNTRIES } from '@gacp/core';

/** Cookie-free funnel count (no identifier stored): see POST /api/funnel/:step. */
export type FunnelStep = 'buy_now_click' | 'checkout_open' | 'checkout_blocked' | 'whatsapp_click' | 'rfq_form_start' | 'rfq_submit_ok' | 'rfq_submit_error'
  | 'rfq_page_engaged' | 'supplier_page_engaged' | 'affiliate_page_engaged'; // 24 Dec: real views (EngagedView)
export function countStep(step: FunnelStep, country: string) {
  if (!step.startsWith('rfq_submit') && isOurTeam()) return; // visits are filtered; a request that is sent always counts
  try {
    void fetch(`/api/funnel/${step}`, { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true, body: JSON.stringify(/^[A-Z]{2}$/.test(country) ? { country } : {}) }).catch(() => undefined);
  } catch { /* counting never blocks the shopper */ }
}

export function marketCountry(): string {
  const m = typeof document !== 'undefined' ? document.cookie.match(/(?:^|; )market=([A-Z]{2})/) : null;
  return m ? m[1]! : 'US';
}

/**
 * 29 Dec 2026: 64 "real views" of /rfq/new in 5 days were mostly our own. A browser that has signed in to Admin is marked, and
 * its visits are left out of these counts and, through the cookie, of the server's page counts (apps/server/pageviews.mjs).
 */
export function markOurTeam() {
  try { localStorage.setItem('bs_team', '1'); document.cookie = 'bs_team=1; path=/; max-age=31536000; samesite=lax; secure'; } catch { /* storage off */ }
}
function isOurTeam(): boolean { try { return localStorage.getItem('bs_team') === '1'; } catch { return false; } }

/** Country of a time zone name, from the browser's own list; '' when the browser has no list or the zone is not a country's. */
export function countryOfTimeZone(zone: string | undefined): string {
  if (!zone) return '';
  for (const [code] of SERVED_COUNTRIES) {
    try {
      const l = new Intl.Locale(`und-${code}`) as Intl.Locale & { getTimeZones?: () => string[]; timeZones?: string[] };
      if ((l.getTimeZones?.() ?? l.timeZones ?? []).includes(zone)) return code;
    } catch { /* unknown region */ }
  }
  return '';
}
/** Where the visitor probably is, for daily totals by country only. Taken from the device's time zone: no IP address, nothing stored. */
export function visitorCountry(): string {
  try { return countryOfTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return ''; }
}
