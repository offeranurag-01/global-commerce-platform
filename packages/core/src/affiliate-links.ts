/**
 * Affiliate link management (S6, S18.5, AC6).
 *
 * - Links are built from a programme-approved template only.
 * - The destination host must be on the programme's allowlist.
 * - Existing query parameters on the merchant URL are preserved.
 * - We never overwrite an attribution parameter that is already present and
 *   belongs to someone else (S18.5): building fails instead.
 */

export interface LinkTemplate {
  /** e.g. "https://network.example/click?pid={publisherId}&url={encodedUrl}" or "{url}" */
  template: string;
  /** attribution params appended directly to the merchant URL, e.g. { tag: 'mystore-21' } */
  appendParams?: Record<string, string>;
  allowedHosts: string[];
  publisherId?: string;
  subIdParam?: string;
}

export class AffiliateLinkError extends Error {}

function hostAllowed(host: string, allowed: string[]): boolean {
  const h = host.toLowerCase();
  return allowed.some((a) => {
    const x = a.toLowerCase();
    return h === x || h.endsWith(`.${x}`);
  });
}

export function buildAffiliateLink(merchantUrl: string, t: LinkTemplate, subId?: string): string {
  let url: URL;
  try {
    url = new URL(merchantUrl);
  } catch {
    throw new AffiliateLinkError('invalid merchant URL');
  }
  if (url.protocol !== 'https:') throw new AffiliateLinkError('merchant URL must be https');
  if (!hostAllowed(url.hostname, t.allowedHosts))
    throw new AffiliateLinkError(`host ${url.hostname} not in programme allowlist`);

  for (const [k, raw] of Object.entries(t.appendParams ?? {})) {
    // {publisherId} in a value (e.g. Amazon: { tag: '{publisherId}' }) comes from the AFF_* env var, never the database
    const v = raw.replaceAll('{publisherId}', t.publisherId ?? '');
    if (!v) throw new AffiliateLinkError(`attribution parameter "${k}" is empty (publisher id env var not set?)`);
    const existing = url.searchParams.get(k);
    if (existing != null && existing !== v)
      throw new AffiliateLinkError(`refusing to overwrite existing attribution parameter "${k}"`);
    url.searchParams.set(k, v);
  }
  if (subId && t.subIdParam && !t.template.includes('{subId}')) url.searchParams.set(t.subIdParam, subId);

  const finalMerchant = url.toString();
  if (t.template === '{url}') return finalMerchant;
  return t.template
    .replaceAll('{encodedUrl}', encodeURIComponent(finalMerchant))
    .replaceAll('{url}', finalMerchant)
    .replaceAll('{publisherId}', encodeURIComponent(t.publisherId ?? ''))
    .replaceAll('{subId}', encodeURIComponent(subId ?? ''));
}

/** Verifies a built link still carries every required attribution value. */
export function linkPreservesAttribution(link: string, t: LinkTemplate): boolean {
  const target = (() => {
    const u = new URL(link);
    if (t.template === '{url}') return u;
    for (const v of u.searchParams.values()) {
      try {
        const inner = new URL(v);
        if (hostAllowed(inner.hostname, t.allowedHosts)) return inner;
      } catch {
        /* not a URL */
      }
    }
    return u;
  })();
  return Object.entries(t.appendParams ?? {}).every(([k, v]) => target.searchParams.get(k) === v.replaceAll('{publisherId}', t.publisherId ?? ''));
}
