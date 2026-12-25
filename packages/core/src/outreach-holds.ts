/**
 * Outreach holds (25 Dec 2026, MATEST): companies a thread is writing to BY HAND must never also get an automatic first email
 * or follow-up from any stream. A hold is a whole domain (it also covers its subdomains) or one address, for a free-mail
 * sender where holding the domain would block thousands of strangers. Unlike outreach_suppressions (opt-outs, bounces), a
 * hold does NOT stop "Send email from info@" (owner outbox): the hand-sent emails are the reason for the hold.
 */
export type OutreachHold = { target: string; kind: 'domain' | 'address' };

const DOMAIN = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
/** Free-mail domains: hold one address there, never the whole domain. */
export const FREE_MAIL_DOMAINS = ['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in', 'yahoo.co.uk', 'hotmail.com', 'hotmail.co.uk',
  'outlook.com', 'outlook.co.nz', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'gmx.com',
  'mail.com', 'yandex.com', 'zoho.com', 'rediffmail.com', 'qq.com', '163.com'];

export function parseHold(raw: string): OutreachHold | { error: string } {
  let v = String(raw ?? '').trim().toLowerCase();
  if (!v) return { error: 'empty' };
  if (v.includes('@')) {
    const [local, domain, extra] = v.split('@');
    if (extra !== undefined || !local || !/^[a-z0-9._%+-]{1,64}$/.test(local) || !domain || !DOMAIN.test(domain)) return { error: 'not a valid address' };
    return { target: v, kind: 'address' };
  }
  v = v.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
  if (!DOMAIN.test(v)) return { error: 'not a valid domain' };
  if (FREE_MAIL_DOMAINS.includes(v)) return { error: 'free-mail domain: hold the single address instead' };
  return { target: v, kind: 'domain' };
}

/** SQL condition: the address in `emailExpr` is not held (by its address, its domain or a parent domain). */
export const notHeldEmailSql = (emailExpr: string): string =>
  `NOT EXISTS (SELECT 1 FROM outreach_holds h WHERE (h.held_until IS NULL OR h.held_until >= current_date) AND (h.target = lower(${emailExpr}::text)
    OR h.target = lower(split_part(${emailExpr}::text, '@', 2)) OR lower(split_part(${emailExpr}::text, '@', 2)) LIKE '%.' || h.target))`;

/** SQL condition: the website host in `hostExpr` is not a held domain (address holds don't apply to a host). */
export const notHeldHostSql = (hostExpr: string): string =>
  `NOT EXISTS (SELECT 1 FROM outreach_holds h WHERE (h.held_until IS NULL OR h.held_until >= current_date) AND position('@' in h.target) = 0
    AND (h.target = lower(regexp_replace(${hostExpr}::text, '^www\\.', '')) OR lower(${hostExpr}::text) LIKE '%.' || h.target))`;
