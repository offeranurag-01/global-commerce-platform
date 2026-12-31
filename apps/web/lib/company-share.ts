import QRCode from 'qrcode';
import { api, SITE_URL } from './api';

export type Company = { slug: string; company: string; kind: string; country_code: string; website: string | null; categories: string[]; buys: string[]; ships_to: string[]; description: string | null; verified_at: string | null; items: string[] };
/** A company page exists only for a verified business that switched it on; card, catalogue, QR code and badge follow the same rule. */
export const getCompany = async (slug: string, items = false) => (/^[a-z0-9-]{3,80}$/.test(slug) ? api<Company>(`/companies/${slug}${items ? '?items=all' : ''}`, { revalidate: 300 }) : null);

/** The page address with a plain source tag, so Admin counts visits that come from a card, catalogue or badge. */
export const companyUrl = (slug: string, source: 'card' | 'catalogue' | 'badge' | 'share') => `${SITE_URL}/companies/${slug}?utm_source=supplier-${source}&utm_campaign=supplier-sharing`;
export const qrSvg = (url: string) => QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#0B2033', light: '#FFFFFF' } });

const xml = (s: string) => s.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** "Verified on BuySense" badge. The date is the day our team checked the company; without that date the badge makes no claim. */
export function badgeSvg(company: string, verifiedAt: string | null): string {
  const name = company.length > 30 ? `${company.slice(0, 29).trimEnd()}…` : company;
  const line = verifiedAt ? `Verified on BuySense · ${new Date(verifiedAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })}` : 'Listed on BuySense';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="64" viewBox="0 0 260 64" role="img" aria-label="${xml(`${company}: ${line}`)}"><rect x=".5" y=".5" width="259" height="63" rx="11.5" fill="#fff" stroke="#CBD5DF"/><circle cx="32" cy="32" r="16" fill="#0F766E"/><path d="M24.5 32.5l5 5 10-11" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><g font-family="Inter,Segoe UI,Arial,sans-serif" fill="#0B2033"><text x="58" y="28" font-size="13" font-weight="700" textLength="${Math.min(190, Math.round(name.length * 7.2))}" lengthAdjust="spacingAndGlyphs">${xml(name)}</text><text x="58" y="46" font-size="11.5" fill="#0F766E">${line}</text></g></svg>`;
}
export const svgResponse = (svg: string, fileName?: string) => new Response(svg, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'Cross-Origin-Resource-Policy': 'cross-origin',
  ...(fileName ? { 'Content-Disposition': `attachment; filename="${fileName}"` } : {}) } });
