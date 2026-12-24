/**
 * Free company-contact pipeline (owner 17 Dec 2026 17:49 UTC "build the free ways", 17:51 UTC "all over the world").
 * No AI cost, no scraped/leaked/bought lists:
 * 1. Companies come from Wikidata (CC0 open data: name, official website, country, industry). Other official registries
 *    (UK Companies House, SEC EDGAR, OpenCorporates) can be added as sources when their keys/terms allow.
 * 2. A polite crawler reads up to 4 pages of the company's OWN website (home, contact, contact-us, about), respects
 *    robots.txt, skips sites that say not to harvest or use their addresses, keeps only role addresses on the company's own
 *    domain (sales@, procurement@, info@ ...; never personal names) and checks the domain has mail (MX) records.
 * 3. Buyers go to buyer_prospects (sent by the owner's ramp, only to countries in buyer_outreach.countries); suppliers go to
 *    partner_prospects (supplier outreach). EU companies are never queued until a lawyer confirms.
 */
import { naicsTitle, plainCategories } from './naics.js';
import { promises as dns } from 'node:dns';
import { OUTREACH_COLLECT_COUNTRIES, OUTREACH_EMAIL_COUNTRIES, OUTREACH_NEVER, canCollectCountry, excludedTrade, workingCountries, closedCountries } from '@gacp/core';
import type { AgentContext } from '../context.js';
import { acceptableContactEmail } from './outreach.js';

export const EU = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  'IS', 'LI', 'NO']); // EEA too: same GDPR rules
const UA = 'BuySenseBot/1.0 (+https://buysense.online; info@buysense.online)';

/** Industry words → our seven focus categories. Manufacturers become supplier prospects; everyone else buyer prospects. */
const CATEGORIES: { segment: string; re: RegExp }[] = [
  { segment: 'packaging buyers', re: /packag|container|corrugat|carton|paper product/i },
  { segment: 'MRO and industrial supplies buyers', re: /industrial|machinery|engineering|construction|tool|chemical|mining|oil and gas|maintenance/i },
  { segment: 'electronics components buyers', re: /electronic|semiconductor|component|electrical equipment|automotive/i },
  { segment: 'textiles and apparel brands', re: /textile|apparel|clothing|fashion|garment|footwear/i },
  { segment: 'home and gift retailers', re: /retail|home|furniture|gift|consumer goods|department store|houseware|toy/i },
  { segment: 'IT hardware buyers', re: /information technology|computer|IT service|telecommunication|data cent|software/i },
  { segment: 'solar and electrical contractors and distributors', re: /solar|renewable|electric(al)? (utility|power|contract)|energy/i },
];
const SUPPLIER_RE = /manufactur|producer|\bmill\b|factory|wholesal|distribut|export/i;
/** 23 Dec (owner: sales agents in every country): companies whose line of business is selling, sourcing or moving goods
 * for others are invited as partners (consultant programme), not emailed as buyers. */
export const PARTNER_RE = /freight|forward(ing|er)|customs (broker|clearing|agent)|clearing (and|&) forwarding|shipping agen|sales agen|sales representative|manufacturers'? (agent|representative)|commission agen|indent(ing|or)|sourcing (agent|compan|service)|buying (agent|office|house)|trading (company|house)|import(-| and | & )export (agent|consult|compan|trad)|trade (consult|representat|agen)|wholesale trade agents|\blogistics\b|^(international |foreign )?trade$|import(\/| and | & )export\b/i;
export function classifyIndustry(industry: string): { segment: string; role: 'buyer' | 'supplier' | 'partner' } | null {
  if (PARTNER_RE.test(industry)) return { segment: 'sales agents and trade partners', role: 'partner' };
  const c = CATEGORIES.find((x) => x.re.test(industry));
  const supplier = SUPPLIER_RE.test(industry);
  // 21 Dec (owner: no fixed products or services): any other industry is a possible buyer, under its own industry name.
  if (!c && !supplier) { const own = industry.toLowerCase().replace(/[^a-z0-9 &,-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); return own.length >= 3 ? { segment: own, role: 'buyer' } : null; }
  return { segment: c?.segment ?? 'general manufacturing', role: supplier ? 'supplier' : 'buyer' };
}

/** 22 Dec: one bad %-escape in a mailto link ("URI malformed") stopped a whole crawl run. */
export function safeDecode(s: string): string { try { return decodeURIComponent(s); } catch { return s; } }

// ---------- fetching (injectable for tests) ----------
type Fetch = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; url?: string; text: () => Promise<string>; headers?: { get(n: string): string | null } }>;
let fetchImpl: Fetch = (u, i) => fetch(u, i as RequestInit) as never;
let mxImpl: (domain: string) => Promise<boolean> = async (d) => { try { return (await dns.resolveMx(d)).length > 0; } catch { return false; } };
/** True once a test has replaced the crawler's fetch: other downloads (open-tender registry files) then stay off the network too. */
export let crawlerFetchStubbed = false;
export function setCrawlerFetchForTests(f: Fetch | null, mx?: (domain: string) => Promise<boolean>) { crawlerFetchStubbed = f !== null; fetchImpl = f ?? ((u, i) => fetch(u, i as RequestInit) as never); if (mx) mxImpl = mx; }

/**
 * Reads at most maxBytes of a response body, then stops the download (23 Dec 2026). Reading the whole body first and
 * slicing afterwards let one huge page or registry file fill the website process's memory: A37 runs inside the web app,
 * and the host restarted the site whenever that happened (about 20 A37 runs cut off since 22 Dec, outage 08:46 UTC).
 */
/** Admin switch (23 Dec): system_settings 'a37_crawl_paused' = true stops A37's crawling and downloads; emails keep going. */
export async function crawlPaused(db: { query: (q: string) => Promise<{ rows: { value: unknown }[] }> }): Promise<boolean> {
  const v = (await db.query(`SELECT value FROM system_settings WHERE key='a37_crawl_paused'`).catch(() => ({ rows: [] as { value: unknown }[] }))).rows[0]?.value;
  return v === true || v === 'true' || (typeof v === 'object' && v !== null && (v as { paused?: unknown }).paused === true);
}

export async function readCapped(r: { text: () => Promise<string>; body?: unknown }, maxBytes: number): Promise<string> {
  const body = r.body as ReadableStream<Uint8Array> | null | undefined;
  if (!body || typeof (body as ReadableStream).getReader !== 'function') return (await r.text()).slice(0, maxBytes);
  const reader = body.getReader(); const dec = new TextDecoder(); let out = ''; let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const take = value.byteLength > maxBytes - bytes ? value.subarray(0, maxBytes - bytes) : value;
      out += dec.decode(take, { stream: true }); bytes += take.byteLength;
      if (bytes >= maxBytes) break;
    }
  } finally { void reader.cancel().catch(() => undefined); }
  return out + dec.decode();
}

export async function crawlerGet(url: string, maxBytes = 400_000, timeoutMs = 8000): Promise<{ status: number; text: string; finalUrl: string } | null> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetchImpl(url, { headers: { 'User-Agent': UA, Accept: 'text/html,text/plain' }, signal: ctl.signal });
    const ct = r.headers?.get('content-type') ?? 'text/html';
    if (!/text\/|html|xml|json/i.test(ct)) return { status: r.status, text: '', finalUrl: r.url ?? url };
    return { status: r.status, text: await readCapped(r, maxBytes), finalUrl: r.url ?? url };
  } catch { return null; } finally { clearTimeout(t); }
}

/** True when the https page really shows this address (checks an AI-reported contact before we ever email it). */
export async function pageShowsEmail(url: string, email: string): Promise<boolean> {
  try { if (new URL(url).protocol !== 'https:') return false; } catch { return false; }
  const r = await crawlerGet(url);
  if (!r || r.status >= 400) return false;
  const text = r.text.toLowerCase().replace(/&#64;|&#x40;|\[at\]|\(at\)/g, '@');
  return text.includes(email.toLowerCase());
}

/** robots.txt check for our bot (group "*" or "BuySenseBot"): longest matching Allow/Disallow wins. */
export function robotsAllows(robots: string, path: string): boolean {
  let applies = false, seenAgent = false; const rules: { allow: boolean; p: string }[] = [];
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim(); if (!line) continue;
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line); if (!m) continue;
    const k = m[1]!.toLowerCase(), v = m[2]!.trim();
    if (k === 'user-agent') { if (!seenAgent) applies = false; seenAgent = true; if (v === '*' || /buysensebot/i.test(v)) applies = true; continue; }
    seenAgent = false;
    if (applies && (k === 'allow' || k === 'disallow') && v) rules.push({ allow: k === 'allow', p: v.replace(/\*$/, '') });
  }
  const hit = rules.filter((r) => path.startsWith(r.p)).sort((a, b) => b.p.length - a.p.length)[0];
  return !hit || hit.allow;
}

/** The site says not to collect or use its addresses for unsolicited mail: respect it. */
export const NO_HARVEST = /(do not|don't|must not|may not)\s+(harvest|collect|scrape|use (these|this|our) (e-?mail )?address)|no unsolicited|not (to )?be used for (unsolicited|marketing|commercial)|unsolicited (commercial )?(e-?mail|messages?) (is|are) (not|prohibited)/i;
const ROLE = /^(procurement|purchasing|purchase|sourcing|buying|buyer|supply|supplychain|vendor|vendors|sales|info|contact|contactus|enquir(y|ies)|inquir(y|ies)|hello|office|business|bd|partners?|trade|export|import|orders?|wholesale|general|mail|admin)([._-]?[a-z]{0,10})?@/i;
const PREFER = ['procurement', 'purchasing', 'sourcing', 'buying', 'supply', 'vendor', 'sales', 'trade', 'export', 'wholesale', 'business', 'partners', 'info', 'contact', 'enquir', 'inquir', 'hello', 'office'];

/** Role addresses on the company's own domain, best first. Personal-looking addresses (first.last@) are never returned. */
export function extractRoleEmails(html: string, host: string): string[] {
  const text = html.replace(/&#64;|&#x40;|\s*\[at\]\s*|\s*\(at\)\s*/gi, '@').replace(/&#46;|\s*\[dot\]\s*|\s*\(dot\)\s*/gi, '.');
  const found = new Set<string>();
  for (const m of text.matchAll(/(?:mailto:)?([a-z0-9._%+-]{1,64}@[a-z0-9.-]+\.[a-z]{2,24})/gi)) {
    const e = acceptableContactEmail(safeDecode(m[1]!).split('?')[0], host);
    if (e && ROLE.test(e)) found.add(e);
  }
  const rank = (e: string) => { const i = PREFER.findIndex((p) => e.startsWith(p)); return i < 0 ? 99 : i; };
  return [...found].sort((a, b) => rank(a) - rank(b));
}

export interface CrawlResult { status: 'found' | 'no_email' | 'blocked' | 'error'; email?: string; page?: string; note?: string; catalogue?: string }

/** A published catalogue, price list or products page on the company's own site (for supplier comparison later). */
export function findCatalogueLink(html: string, origin: string): string | null {
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,120}?)<\/a>/gi)) {
    const label = m[2]!.replace(/<[^>]+>/g, ' ');
    if (!/price ?list|catalog(ue)?|wholesale|our products|product range|products/i.test(`${label} ${m[1]}`)) continue;
    try { const u = new URL(m[1]!, origin); if (u.hostname.replace(/^www\./, '') === new URL(origin).hostname.replace(/^www\./, '') && /^https?:$/.test(u.protocol)) return u.toString(); } catch { /* skip */ }
  }
  return null;
}

/** Same-site links that usually show a business address: contact, about, procurement, suppliers/vendors, work with us. */
export function contactLinks(html: string, origin: string, max = 3): string[] {
  const out: string[] = []; const host = new URL(origin).hostname.replace(/^www\./, '');
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,120}?)<\/a>/gi)) {
    const label = `${m[2]!.replace(/<[^>]+>/g, ' ')} ${m[1]}`;
    if (!/contact|about|procure|purchas|supplier|vendor|work[- ]?with[- ]?us|enquir|inquir|get[- ]in[- ]touch|reach[- ]us|locations?|offices?/i.test(label)) continue;
    try {
      const u = new URL(m[1]!, origin);
      if (!/^https?:$/.test(u.protocol) || u.hostname.replace(/^www\./, '') !== host || /\.(pdf|jpe?g|png|zip|docx?)$/i.test(u.pathname)) continue;
      const path = u.pathname + u.search;
      if (path !== '/' && !out.includes(path)) out.push(path);
    } catch { /* skip */ }
    if (out.length >= max) break;
  }
  return out;
}

/** Up to 6 pages of the company's own site: home, contact/about pages linked from it, then the usual paths. */
export async function crawlCompany(website: string): Promise<CrawlResult> {
  let base: URL; try { base = new URL(website); if (!/^https?:$/.test(base.protocol)) return { status: 'error', note: 'bad url' }; } catch { return { status: 'error', note: 'bad url' }; }
  const origin = `https://${base.hostname}`; const host = base.hostname.replace(/^www\./, '').toLowerCase();
  const robots = await crawlerGet(`${origin}/robots.txt`, 200_000);
  const robotsTxt = robots && robots.status < 400 ? robots.text : '';
  if (robotsTxt && !robotsAllows(robotsTxt, '/')) return { status: 'blocked', note: 'robots.txt disallows' };
  let reached = false; let catalogue: string | null = null;
  // 21 Dec (GMV thread: contact discovery is the bottleneck): after the home page, follow the site's own contact/about/
  // procurement/supplier links (often /pages/contact, /contact.html, /company/contact-us), then the usual paths; max 6 pages.
  const paths = ['/', '/contact', '/contact-us', '/about']; let tried = 0;
  for (let i = 0; i < paths.length && tried < 6; i++) {
    const path = paths[i]!;
    if (robotsTxt && !robotsAllows(robotsTxt, path.split('?')[0]!)) continue;
    tried++;
    const page = await crawlerGet(`${origin}${path}`);
    if (!page || page.status >= 400) continue;
    reached = true;
    if (NO_HARVEST.test(page.text)) return { status: 'blocked', note: 'site asks not to collect or use its addresses' };
    catalogue ??= findCatalogueLink(page.text, origin);
    if (path === '/') paths.splice(1, 0, ...contactLinks(page.text, origin).filter((x) => !paths.includes(x)));
    const emails = extractRoleEmails(page.text, host);
    for (const e of emails) {
      if (await mxImpl(e.split('@')[1]!)) return { status: 'found', email: e, page: `${origin}${path}`, ...(catalogue ? { catalogue } : {}) };
    }
    await new Promise((r) => setTimeout(r, Number(process.env.CRAWL_DELAY_MS ?? 1000))); // polite: 1 page a second per site
  }
  return reached ? { status: 'no_email' } : { status: 'error', note: 'site not reachable' };
}

// ---------- sources ----------
const WIKIDATA = 'https://query.wikidata.org/sparql';
// 21 Dec: kept for reference only; Wikidata now takes companies in ANY industry (owner: no fixed products or services).
export const INDUSTRY_RE = 'packag|container|corrugat|industrial|machinery|engineering|construction|chemical|electronic|semiconductor|electrical|textile|apparel|clothing|garment|retail|furniture|consumer goods|information technology|computer|telecommunication|solar|renewable|energy|wholesale|distribut|logistic|manufactur';

/** Wikidata asked us to slow down (HTTP 429/503) or timed out: carries how long to wait before the next query. */
export class WikidataBusy extends Error { constructor(msg: string, public waitMs: number) { super(msg); } }

/** One page of Wikidata companies (official website + industry) for one country. Follows the query service's usage
 * rules: one query at a time, a User-Agent naming the bot and its site (no personal details), Retry-After honoured. */
export async function wikidataCompanies(country: string, offset: number, limit = WIKIDATA_PAGE): Promise<{ id: string; name: string; website: string; industry: string }[]> {
  if (!/^[A-Z]{2}$/.test(country)) return [];
  const q = `SELECT ?item (SAMPLE(?n) AS ?name) (SAMPLE(?w) AS ?website) (SAMPLE(?il) AS ?industry) WHERE {
  ?c wdt:P297 "${country}". ?item wdt:P17 ?c; wdt:P856 ?w; wdt:P452 ?ind. ?ind rdfs:label ?il FILTER(lang(?il)="en")
  ?item rdfs:label ?n FILTER(lang(?n)="en")
  FILTER NOT EXISTS { ?item wdt:P576 ?dissolved }
} GROUP BY ?item ORDER BY ?item LIMIT ${limit} OFFSET ${Math.max(0, Math.floor(offset))}`;
  // 21 Dec: the 8-second page timeout always cut this query off; the query service allows up to 60 seconds.
  // 22 Dec: 50-row pages (was 100) so the query finishes well inside that.
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 55_000);
  try {
    const r = await fetchImpl(`${WIKIDATA}?format=json&query=${encodeURIComponent(q)}`, { headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json' }, signal: ctl.signal });
    if (r.status === 429 || r.status === 503 || r.status === 403) {
      // 403 = the service refused our client (22 Dec: 5 times from Hostinger): wait an hour rather than retry every run.
      const ra = Number(r.headers?.get('retry-after') ?? NaN);
      throw new WikidataBusy(`wikidata ${r.status}`, Math.min(24 * 3600_000, Math.max(r.status === 403 ? 3600_000 : 10 * 60_000, Number.isFinite(ra) ? ra * 1000 : 0)));
    }
    if (r.status >= 400) throw new Error(`wikidata ${r.status}`);
    const rows = (JSON.parse((await r.text()).slice(0, 5_000_000))?.results?.bindings ?? []) as Record<string, { value: string }>[];
    return rows.map((b) => ({ id: b.item!.value.replace(/^.*\//, ''), name: b.name?.value ?? '', website: b.website?.value ?? '', industry: b.industry?.value ?? '' }))
      .filter((x) => x.name && /^https?:\/\//.test(x.website));
  } catch (e) {
    if (e instanceof WikidataBusy || (e as Error).message?.startsWith('wikidata ')) throw e;
    throw new WikidataBusy('wikidata unreachable or timed out (55 s)', 15 * 60_000); // a timed-out query used the service's time: wait
  } finally { clearTimeout(t); }
}

/** Worldwide country rotation for sources (owner 22 Dec: the whole world except Pakistan and sanctioned countries). Emailable
 * countries first, largest trading economies first; EU/EEA and opt-in-law markets are collected last and never emailed. */
export const SOURCE_COUNTRIES = OUTREACH_COLLECT_COUNTRIES;
/** 22 Dec: Wikidata goes round the countries we may email, except the US: SAM.gov already gives 55,000 US companies, and
 * draining the US first (thousands of Wikidata pages) kept every crawl US-only. Collect-only countries wait for the lawyer. */
export const WIKIDATA_COUNTRIES = OUTREACH_EMAIL_COUNTRIES.filter((c) => c !== 'US');
export const WIKIDATA_PAGE = 50;
/** 22 Dec: refill keeps going until this many Wikidata companies wait (was 1,500), so every country gets its page each day; the
 * crawler takes countries in turn, so a deep queue never makes one country wait behind another. */
export const WIKIDATA_MIN_QUEUED = 6000;

type WdState = { wdBackoffUntil?: string };

/** One country agent per country we may email (owner 22 Dec 16:10 UTC); created on first use from the shared country rule. */
export async function ensureCountryAgents(db: AgentContext['db']): Promise<void> {
  await db.query(`INSERT INTO country_agents (country_code, free_source) SELECT c, CASE WHEN c = 'US' THEN 'sam' END FROM unnest($1::text[]) c
    ON CONFLICT (country_code) DO NOTHING`, [OUTREACH_EMAIL_COUNTRIES]);
}

/**
 * Free supplier and buyer search, run by the country agents: each run takes the countries whose turn is oldest and reads their
 * next Wikidata page (owner 22 Dec 16:09 UTC: every country every day). With 3 pages at :20 and 2 at :05/:35/:50 that is ~216
 * country turns a day for 194 Wikidata countries. Wikidata rules: one query at a time, spaced, Retry-After honoured.
 */
/** D22k: while a country is on a holiday hold (US until 2 Jan), the worldwide queue runs dry each day and the held country's
 *  companies fill the crawl, so each refill reads twice as many Wikidata pages (still one query at a time, spaced, with backoff). */
export function refillPages(base: number, now: Date): number { return closedCountries(OUTREACH_EMAIL_COUNTRIES, now).length ? base * 2 : base; }

export async function refillCandidates(ctx: AgentContext, minQueued = WIKIDATA_MIN_QUEUED, basePages = 3): Promise<{ added: number; country?: string; countries?: string[]; waiting?: string }> {
  // Only Wikidata's own queue counts here, so a big monthly SAM.gov import never stops the worldwide refill.
  let added = 0; const countries: string[] = [];
  const st0 = ((await ctx.getState<WdState>()) ?? {}) as WdState;
  if (st0.wdBackoffUntil && new Date(st0.wdBackoffUntil) > ctx.now) return { added, countries, waiting: st0.wdBackoffUntil };
  await ensureCountryAgents(ctx.db);
  // A country whose pages are all read starts again after 30 days (new companies appear).
  await ctx.db.query(`UPDATE country_agents SET wd_offset=0, wd_done_at=NULL WHERE wd_done_at < $1::timestamptz - interval '30 days'`, [ctx.now]);
  const pages = refillPages(basePages, ctx.now);
  for (let i = 0; i < pages; i++) {
    const queued = Number((await ctx.db.query(`SELECT count(*) n FROM company_candidates WHERE status='queued' AND source='wikidata'`)).rows[0].n);
    if (queued >= minQueued) break;
    const agent = (await ctx.db.query(`SELECT country_code, wd_offset FROM country_agents WHERE country_code = ANY($1) AND wd_done_at IS NULL
      ORDER BY last_run_at NULLS FIRST, array_position($1::text[], country_code) LIMIT 1`, [WIKIDATA_COUNTRIES])).rows[0] as { country_code: string; wd_offset: number } | undefined;
    if (!agent) break;
    const country = agent.country_code; const offset = Number(agent.wd_offset);
    countries.push(country);
    let rows: Awaited<ReturnType<typeof wikidataCompanies>> = [];
    try {
      if (i > 0) await new Promise((r) => setTimeout(r, Number(process.env.CRAWL_DELAY_MS ?? 1000))); // one query at a time, spaced
      rows = await wikidataCompanies(country, offset);
    } catch (e) {
      const wait = e instanceof WikidataBusy ? e.waitMs : 15 * 60_000;
      await ctx.setState({ wdBackoffUntil: new Date(ctx.now.getTime() + wait).toISOString() });
      await ctx.db.query(`UPDATE country_agents SET last_error=$2, updated_at=now() WHERE country_code=$1`, [country, (e as Error).message.slice(0, 200)]);
      if (i === 0) throw e; break;
    }
    let mine = 0;
    for (const c of rows) {
      if (!canCollectCountry(country)) continue;
      const cls = classifyIndustry(c.industry); if (!cls || excludedTrade(`${c.name} ${c.industry}`)) continue;
      let host: string; try { host = new URL(c.website).hostname.replace(/^www\./, '').toLowerCase(); } catch { continue; }
      const r = await ctx.db.query(`INSERT INTO company_candidates (source, external_id, name, website, host, country_code, industry, role, segment)
        VALUES ('wikidata',$1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`, [c.id, c.name.slice(0, 160), `https://${host}`, host, country, c.industry.slice(0, 120), cls.role, cls.segment]);
      if (r.rowCount) { added++; mine++; }
    }
    // This country's next page next time round (or done until next month); a first page with nothing = no free source there.
    const done = rows.length < WIKIDATA_PAGE;
    await ctx.db.query(`UPDATE country_agents SET last_run_at=$2, last_added=$3, companies_added=companies_added+$3, last_error=NULL,
        wd_offset=$4, wd_done_at=$5, free_source = CASE WHEN $6::boolean THEN 'none' ELSE 'wikidata' END, updated_at=now() WHERE country_code=$1`,
      [country, ctx.now, mine, done ? 0 : offset + WIKIDATA_PAGE, done ? ctx.now : null, offset === 0 && rows.length === 0]);
  }
  return { added, country: countries[0], countries };
}

/** Where the company record came from, for the prospect's evidence link. */
export function sourceUrl(c: { source: string; external_id: string }): string {
  if (c.source === 'sam') return `https://sam.gov/entity/${encodeURIComponent(c.external_id)}/coreData`;
  if (c.source === 'wikidata') return `https://www.wikidata.org/wiki/${c.external_id}`;
  return c.source;
}

/** Store one crawl result: the candidate's status, and a buyer or supplier prospect when a published email was found. */
export async function saveCrawlResult(db: AgentContext['db'], c: Record<string, any>, r: CrawlResult): Promise<'buyer' | 'supplier' | 'partner' | null> {
  // Owner 22 Dec 13:46 UTC: every trade except the excluded (hazardous) ones; such companies never become prospects.
  const banned = excludedTrade([c.name, c.industry, c.segment].join(' '));
  if (banned) { await db.query(`UPDATE company_candidates SET status='skipped', note=$2, checked_at=now() WHERE id=$1`, [c.id, `excluded trade: ${banned}`]); return null; }
  await db.query(`UPDATE company_candidates SET status=$2, contact_email=$3, contact_source=$4, note=$5, checked_at=now() WHERE id=$1`, [c.id, r.status, r.email ?? null, r.page ?? null, r.note ?? null]);
  if (r.status !== 'found') return null;
  // 22 Dec: name the real line of business (NAICS subsector words), never "NAICS 332710, CA".
  const what = plainCategories([naicsTitle(c.industry), String(c.segment ?? '').replace(/ (buyers|brands|retailers|contractors and distributors)$/, ''), c.industry]).map((x) => x.slice(0, 80)).slice(0, 2);
  if (c.role === 'partner') {
    const ins = await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, needs, contact_email, contact_source, discovered_by, audience, sells)
      VALUES ($1,$2,$3,$4,$5,'{}',$6,$7,'A37-crawl','channel_partner',$8) ON CONFLICT (host) DO NOTHING`, [c.name, c.website, c.host, c.country_code, c.segment, r.email, r.page, what]);
    return ins.rowCount ? 'partner' : null;
  }
  if (c.role === 'buyer') {
    // Owner 21 Dec 12:58 UTC: a buyer can also be a seller of its own products; keep what it does.
    const ins = await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, needs, contact_email, contact_source, discovered_by, audience, sells)
      VALUES ($1,$2,$3,$4,$5,'{}',$6,$7,'A37-crawl','buyer',$8) ON CONFLICT (host) DO NOTHING`, [c.name, c.website, c.host, c.country_code, c.segment, r.email, r.page, what]);
    return ins.rowCount ? 'buyer' : null;
  }
  const kind = /wholesal/i.test(c.industry ?? '') || /^NAICS 42/.test(c.industry ?? '') ? 'wholesaler' : /distribut/i.test(c.industry ?? '') ? 'distributor' : 'manufacturer';
  const ins = await db.query(`INSERT INTO partner_prospects (kind, name, website, host, country_code, categories, discovered_by, contact_email, contact_source, source_url, feed_url)
    VALUES ($1,$2,$3,$4,$5,$6,'A37-crawl',$7,$8,$9,$10) ON CONFLICT (host) DO NOTHING`, [kind, c.name, c.website, c.host, c.country_code,
    what, r.email, r.page, sourceUrl(c as { source: string; external_id: string }), r.catalogue ?? null]);
  return ins.rowCount ? 'supplier' : null;
}

/** Crawl queued companies within a time box; found contacts become buyer or supplier prospects. */
export async function crawlCandidates(ctx: AgentContext, maxCompanies = Number(process.env.CRAWL_MAX_COMPANIES ?? 300), timeBoxMs = 150_000, concurrency = Number(process.env.CRAWL_CONCURRENCY ?? 16)): Promise<{ crawled: number; found: number; buyers: number; suppliers: number; partners: number }> {
  const started = Date.now(); let crawled = 0, found = 0, buyers = 0, suppliers = 0, partners = 0;
  // 22 Dec (owner: not 2-3 countries): every country takes turns, buyers and suppliers alike, so the 25,000 queued US
  // (SAM.gov) companies no longer fill each run. Countries we may email come before collect-only ones (EU, opt-in markets).
  // D22k (23 Dec report: 82% of the search was US while US emails wait until 2 Jan): countries on a holiday hold come after
  // the working ones, so their companies are crawled only when nothing else is queued.
  const rows = (await ctx.db.query(`SELECT * FROM (SELECT c.*, row_number() OVER (PARTITION BY c.country_code, c.role
        ORDER BY (coalesce(c.segment, 'general manufacturing') <> 'general manufacturing') DESC, c.created_at) turn
      FROM company_candidates c WHERE c.status='queued' AND (c.checked_at IS NULL OR c.checked_at < now() - interval '2 hours')
      AND NOT (coalesce(c.country_code, '') = ANY($3))
      AND NOT EXISTS (SELECT 1 FROM buyer_prospects b WHERE b.host=c.host) AND NOT EXISTS (SELECT 1 FROM partner_prospects p WHERE p.host=c.host)) q
    ORDER BY (country_code = ANY($4)) DESC, (country_code = ANY($2)) DESC, turn, (role = 'buyer') DESC, source LIMIT $1`, [maxCompanies, OUTREACH_EMAIL_COUNTRIES, Object.keys(OUTREACH_NEVER), workingCountries(OUTREACH_EMAIL_COUNTRIES, ctx.now)])).rows;
  // 21 Dec: one site at a time managed ~15 companies a run; several sites in parallel (each still 1 page a second, robots.txt
  // respected) gets through ~100 a run. Each site is still crawled by one worker only.
  let next = 0;
  const one = async (c: Record<string, any>) => {
    // 22 Dec: claim the row first, so the GitHub Actions crawler and A37 never crawl the same site twice.
    const claimed = await ctx.db.query(`UPDATE company_candidates SET checked_at=now() WHERE id=$1 AND status='queued' AND (checked_at IS NULL OR checked_at < now() - interval '2 hours') RETURNING id`, [c.id]);
    if (!claimed.rowCount) return;
    crawled++;
    const r = await crawlCompany(c.website);
    const saved = await saveCrawlResult(ctx.db, c, r);
    if (r.status === 'found') found++;
    if (saved === 'buyer') buyers++; else if (saved === 'supplier') suppliers++; else if (saved === 'partner') partners++;
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, rows.length)) }, async () => {
    while (next < rows.length && Date.now() - started <= timeBoxMs) await one(rows[next++]!);
  }));
  await ctx.log('info', 'company crawl', { crawled, found, buyers, suppliers, partners });
  return { crawled, found, buyers, suppliers, partners };
}
