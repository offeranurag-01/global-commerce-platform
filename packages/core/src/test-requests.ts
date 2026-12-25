/**
 * Internal test requests (25 Dec 2026, launch form test): a business request whose text starts with "TEST -" and that was sent
 * from our own domain. It goes through confirmation and A40's first answer like any request (that is what is tested), but
 * nothing about it leaves our system: no supplier alert or welcome list, no "open demand" in outreach, no seller matching.
 * The own-domain check stops an outsider from hiding a real request by typing "TEST".
 */
export const TEST_REQUEST_DOMAIN = 'buysense.online';

export const isTestRequest = (r: { request_text?: string | null; email?: string | null }): boolean =>
  /^TEST\s*-/i.test((r.request_text ?? '').trim()) && (r.email ?? '').trim().toLowerCase().endsWith(`@${TEST_REQUEST_DOMAIN}`);

/** SQL condition that leaves out test requests; `alias` is the shopping_requests alias, e.g. 'r.' or ''. */
export const notTestRequestSql = (alias = ''): string =>
  `NOT (btrim(${alias}request_text) ~* '^TEST\\s*-' AND lower(btrim(${alias}email::text)) LIKE '%@${TEST_REQUEST_DOMAIN}')`;
