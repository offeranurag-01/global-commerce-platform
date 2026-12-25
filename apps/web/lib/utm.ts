/** The campaign tags of the link a visitor came through, read from the page address only (no cookie, nothing stored on the device). */
export function utmFromUrl(search = window.location.search): { utmSource?: string; utmCampaign?: string } {
  const q = new URLSearchParams(search);
  return { utmSource: q.get('utm_source') ?? undefined, utmCampaign: q.get('utm_campaign') ?? undefined };
}
/** /supplier with the same tags, so they survive sign-in and sign-up (?next=...). */
export function withUtm(path: string, search = window.location.search): string {
  const { utmSource, utmCampaign } = utmFromUrl(search); const q = new URLSearchParams();
  if (utmSource) q.set('utm_source', utmSource); if (utmCampaign) q.set('utm_campaign', utmCampaign);
  return q.size ? `${path}?${q}` : path;
}
