/**
 * Which countries outreach may collect from and email (owner 22 Dec 2026 06:16 UTC: "don't depend on 2-3 countries,
 * explore all over the world except Pakistan"). One list for buyer and supplier outreach and the crawler.
 *
 * - NEVER (not collected, not emailed): Pakistan (owner: no India-Pakistan trade) and countries under comprehensive or
 *   near-comprehensive trade sanctions. Party-level screening (sanctions lists of named companies) is separate and
 *   must happen before any deal.
 * - COLLECT ONLY (collected, never emailed): the EU/EEA and Switzerland until a lawyer confirms (owner 17 Dec), and
 *   markets whose law needs prior consent even for business email (checked 22 Dec 2026, reasons below).
 * - Everything else: collected and emailed, with the sender named, a postal address and a working opt-out in every email.
 */
import { WORLD_COUNTRIES } from './world-countries.js';

export const OUTREACH_NEVER: Record<string, string> = {
  PK: 'owner 22 Dec: no trade between India and Pakistan',
  CU: 'trade sanctions (US embargo)', IR: 'trade sanctions (UN, US, EU)', KP: 'trade sanctions (UN, US, EU)', SY: 'trade sanctions (US, EU)',
  RU: 'trade sanctions (US, EU, UK)', BY: 'trade sanctions (US, EU, UK)', VE: 'trade sanctions (US)', MM: 'trade sanctions (US, EU, UK)', AF: 'trade sanctions (UN, Taliban)',
};

const EU_EEA = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  'NO', 'IS', 'LI'];
export const OUTREACH_COLLECT_ONLY: Record<string, string> = {
  ...Object.fromEntries(EU_EEA.map((c) => [c, 'EU/EEA: no cold email until a lawyer confirms (owner 17 Dec)'])),
  CH: 'Switzerland: Unfair Competition Act needs consent for mass advertising, business recipients included',
  KR: 'South Korea: Network Act Art. 50 needs prior consent (opt-in) for advertising email',
  CN: 'China: Internet E-mail Services Measures need express consent for advertising email',
  VN: 'Vietnam: Decree 91/2020 needs express consent before advertising email',
  ZA: 'South Africa: POPIA s69 needs consent, and companies count as data subjects',
  IL: 'Israel: Communications Law s30A needs prior consent for advertising messages',
};

/** Places with no businesses to contact (uninhabited or research stations). */
const EMPTY = new Set(['AQ', 'BV', 'HM', 'TF', 'GS', 'UM', 'IO', 'PN']);

/** May we email a business here? Unknown or missing country: no. */
export function canEmailCountry(code: string | null | undefined): boolean {
  const c = String(code ?? '').toUpperCase();
  return /^[A-Z]{2}$/.test(c) && !OUTREACH_NEVER[c] && !OUTREACH_COLLECT_ONLY[c] && !EMPTY.has(c) && WORLD_COUNTRIES.some(([x]) => x === c);
}
/** Singapore Spam Control Act (Second Schedule): unsolicited commercial email sent in bulk starts its subject with "<ADV> ". */
export const outreachSubject = (subject: string, country: string | null | undefined): string =>
  String(country ?? '').toUpperCase() === 'SG' && !subject.startsWith('<ADV>') ? `<ADV> ${subject}` : subject;
/** May we collect (crawl and store) businesses here? */
export const canCollectCountry = (code: string | null | undefined): boolean => {
  const c = String(code ?? '').toUpperCase();
  return !OUTREACH_NEVER[c] && !EMPTY.has(c) && WORLD_COUNTRIES.some(([x]) => x === c);
};

/** Large trading economies first (they have the most businesses with websites), then the rest of the world A-Z. */
const TRADE_FIRST = ['US', 'IN', 'GB', 'JP', 'CA', 'AU', 'MX', 'BR', 'AE', 'SA', 'SG', 'TR', 'ID', 'MY', 'TH', 'HK', 'TW', 'PH', 'NZ', 'QA', 'KW', 'OM', 'BH',
  'NG', 'KE', 'EG', 'MA', 'GH', 'ET', 'TZ', 'UG', 'BD', 'LK', 'NP', 'CL', 'CO', 'PE', 'AR', 'UY', 'PA', 'CR', 'DO', 'GT', 'EC', 'JO', 'KZ', 'UZ', 'GE', 'AZ', 'UA', 'RS'];
const ordered = [...new Set([...TRADE_FIRST, ...WORLD_COUNTRIES.map(([c]) => c)])];

/** Every country we may email, biggest trading economies first. */
export const OUTREACH_EMAIL_COUNTRIES: string[] = ordered.filter(canEmailCountry);
/** Every country we may collect from: emailable countries first, collect-only ones (EU, opt-in markets) last. */
export const OUTREACH_COLLECT_COUNTRIES: string[] = [...OUTREACH_EMAIL_COUNTRIES, ...ordered.filter((c) => canCollectCountry(c) && !canEmailCountry(c))];
/** The first (largest) markets: AI discovery searches these three hours in four, the rest of the world the fourth. */
export const OUTREACH_MAJOR_MARKETS: string[] = TRADE_FIRST.filter(canEmailCountry);
/** Country-code web endings of every country we may NOT email (plus .eu): a prospect with no known country is emailed only
 * when its site does not end in one of these (e.g. example.com yes, example.de or example.pk no). */
export const OUTREACH_BLOCKED_TLDS: string[] = ['eu', ...WORLD_COUNTRIES.map(([c]) => c).filter((c) => !canEmailCountry(c)).map((c) => c.toLowerCase())];

/** Country-code domains that are not ISO codes. */
const TLD_COUNTRY: Record<string, string> = { uk: 'GB', eu: 'EU' };
/**
 * Cold-email guard on the ADDRESS itself (23 Dec 2026: info@acd-gruppe.de was emailed although EU/EEA cold email is held,
 * because the prospect's saved country wasn't Germany). A country-code domain (.de, .fr, .eu, .ch, .pk, .ru…) must be a
 * country we may email; generic domains (.com, .org, .net…) fall back to the prospect's country check.
 * Returns the reason when the address must not get a cold email, else null.
 */
export function coldEmailBlockedByDomain(email: string | null | undefined): string | null {
  const domain = String(email ?? '').toLowerCase().split('@')[1] ?? '';
  const tld = domain.split('.').pop() ?? '';
  if (!/^[a-z]{2}$/.test(tld)) return null;
  const cc = TLD_COUNTRY[tld] ?? tld.toUpperCase();
  if (cc === 'EU') return 'EU/EEA domain (.eu): no cold email until a lawyer confirms (owner 17 Dec)';
  if (OUTREACH_NEVER[cc]) return `.${tld} domain: ${OUTREACH_NEVER[cc]}`;
  if (OUTREACH_COLLECT_ONLY[cc]) return `.${tld} domain: ${OUTREACH_COLLECT_ONLY[cc]}`;
  return null;
}
