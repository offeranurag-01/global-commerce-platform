/**
 * Posted buyer requirements (owner 23 Dec 07:19 UTC: "any products any country"; coordinator: free, permitted sources of open
 * tenders and purchase requests from as many countries as possible, as "asked now" leads).
 *
 * Sources, each checked 23 Dec 2026 for a licence that allows reuse:
 * - UK Contracts Finder OCDS, tender stage: Open Government Licence v3.0 (live API).
 * - Open Contracting Data Registry (data.open-contracting.org) publications whose PUBLISHER declares an open licence
 *   (CC BY, CC0, PDDL, ODC-By, ODbL, OGL, national open-data licences); undeclared or non-commercial (NC) licences are not used.
 *   Countries we don't email (EU/EEA, opt-in-law markets, sanctioned, Pakistan) are not fetched at all.
 * Not used: UNGM (terms forbid it), GeM and CPPP (robots/captcha), login-only boards.
 *
 * Only the procurement contact published in the notice for that tender is used, only while the tender is open (closing at least
 * 3 days ahead), and one buyer organisation is written to once. The email offers to find and invite suppliers to bid, free.
 */
import { createGunzip } from 'node:zlib';
import { Readable } from 'node:stream';
import { createInterface } from 'node:readline';
import { canEmailCountry, parseCountry, excludedTrade, notHeldEmailSql } from '@gacp/core';
import type { AgentContext } from '../context.js';
import { crawlerGet, crawlerFetchStubbed } from './company-crawler.js';

export interface OpenTender {
  source: string; externalId: string; country: string | null; buyerName: string | null; title: string; category: string | null; trade: string | null;
  value: number | null; currency: string | null; closesAt: string | null; publishedOn: string | null; noticeUrl: string | null; contactEmail: string | null;
}

/** Open Contracting registry publications with an open publisher licence, in countries we may email (checked 23 Dec 2026). */
export const REGISTRY_PUBLICATIONS: { id: number; country: string; licence: string }[] = [
  { id: 3, country: 'ZM', licence: 'CC BY 4.0' }, { id: 22, country: 'DO', licence: 'ODbL' }, { id: 34, country: 'MD', licence: 'open definition' },
  { id: 41, country: 'GB', licence: 'OGL v3' }, { id: 39, country: 'GB', licence: 'OGL v3' }, { id: 43, country: 'UY', licence: 'Licencia de Datos Abiertos Uruguay' },
  { id: 63, country: 'PY', licence: 'CC BY 4.0' }, { id: 64, country: 'NG', licence: 'BPP open licence' }, { id: 78, country: 'PE', licence: 'ODC-By' },
  { id: 79, country: 'CA', licence: 'CC BY 4.0' }, { id: 110, country: 'EC', licence: 'CC BY 3.0 EC' }, { id: 116, country: 'NG', licence: 'PDDL' },
  { id: 118, country: 'NG', licence: 'PDDL' }, { id: 163, country: 'NG', licence: 'PDDL' }, { id: 122, country: 'HN', licence: 'CC BY 4.0' },
  { id: 123, country: 'HN', licence: 'CC BY 4.0' }, { id: 130, country: 'UG', licence: 'ODC-By' }, { id: 137, country: 'AR', licence: 'CC BY 4.0' },
  { id: 142, country: 'GT', licence: 'CC BY 4.0' }, { id: 144, country: 'CL', licence: 'CC0' }, { id: 155, country: 'US', licence: 'PDDL' },
  { id: 157, country: 'BR', licence: 'CC BY 4.0' }, { id: 158, country: 'TH', licence: 'CC BY 4.0' }, { id: 32, country: 'MX', licence: 'Libre uso MX' },
  { id: 83, country: 'MX', licence: 'Libre uso MX' }, { id: 148, country: 'MX', licence: 'Libre uso MX' },
];

// Tender portals and free mail: not the buyer's own address.
const NOT_BUYER_MAIL = /(^|\.)(gmail|yahoo|hotmail|outlook|live|aol|icloud|proton(mail)?|multiquote|delta-esourcing|proactis(play)?|in-tend(host)?|bravosolution|jaggaer|atamis|eu-supply|mytenders|tenderlake|due-north|achilles)\./i;
const clean = (s: unknown, max = 200) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const day = (s: unknown) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

/** One OCDS release (or compiled record) → an open tender with the buyer's published contact, or null. */
export function tenderFromRelease(r: any, source: string, fallbackCountry: string | null, now: Date): OpenTender | null {
  const t = r?.tender; if (!t) return null;
  const status = String(t.status ?? '').toLowerCase();
  if (status && !['active', 'planned', 'planning'].includes(status)) return null;
  const end = t.tenderPeriod?.endDate ? new Date(t.tenderPeriod.endDate) : null;
  if (!end || isNaN(end.getTime()) || end.getTime() < now.getTime() + 3 * 86_400_000) return null; // open, closing 3+ days ahead
  const buyer = (r.parties ?? []).find((p: any) => (p.roles ?? []).some((x: string) => x === 'buyer' || x === 'procuringEntity')) ?? r.buyer;
  const email = String(buyer?.contactPoint?.email ?? t.procuringEntity?.contactPoint?.email ?? '').trim().toLowerCase();
  const okMail = /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) && !NOT_BUYER_MAIL.test(email.split('@')[1] ?? '') && !/^(no-?reply|donotreply)/.test(email) ? email : null;
  const title = clean(t.title || t.description, 200); if (!title) return null;
  const country = parseCountry(String(buyer?.address?.countryName ?? '')) ?? fallbackCountry;
  const doc = (t.documents ?? []).find((d: any) => /^https:\/\//.test(String(d?.url ?? '')) && /notice/i.test(String(d?.documentType ?? ''))) ?? (t.documents ?? []).find((d: any) => /^https:\/\//.test(String(d?.url ?? '')));
  return { source, externalId: clean(r.ocid ?? t.id ?? r.id, 300), country: country === 'GB' || /^(england|scotland|wales|northern ireland)$/i.test(String(buyer?.address?.countryName ?? '')) ? 'GB' : country,
    buyerName: clean(buyer?.name, 160) || null, title, category: clean(t.mainProcurementCategory, 20) || null,
    trade: clean(t.classification?.description ?? t.items?.[0]?.classification?.description, 120) || null,
    value: Number.isFinite(Number(t.value?.amount)) ? Number(t.value.amount) : null, currency: t.value?.currency ?? null,
    closesAt: end.toISOString(), publishedOn: day(r.date ?? t.datePublished), noticeUrl: doc?.url ?? null, contactEmail: okMail };
}

async function save(ctx: AgentContext, list: OpenTender[]): Promise<number> {
  let added = 0;
  for (const x of list) {
    const banned = excludedTrade(`${x.title} ${x.trade ?? ''}`);
    const skip = !x.contactEmail ? 'no buyer email in the notice' : !canEmailCountry(x.country) ? `country ${x.country ?? '?'} not emailed` : banned ? `excluded trade: ${banned}` : null;
    const r = await ctx.db.query(`INSERT INTO open_tenders (source, external_id, country_code, buyer_name, title, category, trade, value, currency, closes_at, published_on, notice_url, contact_email, status, note)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) ON CONFLICT (source, external_id) DO NOTHING`,
      [x.source, x.externalId, x.country, x.buyerName, x.title, x.category, x.trade, x.value, x.currency, x.closesAt, x.publishedOn, x.noticeUrl, x.contactEmail, skip ? 'skipped' : 'new', skip]);
    if (r.rowCount) added++;
  }
  return added;
}

/** UK Contracts Finder: tenders published in the last 7 days (OCDS, OGL v3). */
export function parseContractsFinderTenders(d: any, now: Date): OpenTender[] {
  return (d?.releases ?? []).map((r: any) => tenderFromRelease(r, 'contracts_finder_tender', 'GB', now)).filter(Boolean) as OpenTender[];
}

let registryFetch: (url: string) => Promise<Readable | null> = async (url) => {
  if (crawlerFetchStubbed) return null; // tests: never download real registry files (CI has network; 23 Dec timeout)
  const r = await fetch(url, { headers: { 'User-Agent': 'BuySenseBot/1.0 (+https://buysense.online/bot)' }, redirect: 'follow', signal: AbortSignal.timeout(120_000) });
  if (!r.ok || !r.body) return null;
  return Readable.fromWeb(r.body as never);
};
const realRegistryFetch = registryFetch;
export function setRegistryFetchForTests(f: typeof registryFetch | null) { registryFetch = f ?? realRegistryFetch; }

/** One registry publication's current-year file (gzipped JSON lines), read as a stream with a line cap; open tenders only. */
export async function readRegistryPublication(id: number, country: string, now: Date, maxLines = 200_000): Promise<OpenTender[]> {
  const year = now.getUTCFullYear(); const out: OpenTender[] = [];
  for (const name of [`${year}.jsonl.gz`, 'full.jsonl.gz']) {
    const body = await registryFetch(`https://data.open-contracting.org/en/publication/${id}/download?name=${name}`).catch(() => null);
    if (!body) continue;
    const rl = createInterface({ input: body.pipe(createGunzip()), crlfDelay: Infinity }); let n = 0;
    try {
      for await (const line of rl) {
        if (++n > maxLines) break;
        let rec: any; try { rec = JSON.parse(line); } catch { continue; }
        const rel = rec.compiledRelease ?? rec.records?.[0]?.compiledRelease ?? rec;
        const t = tenderFromRelease(rel, `ocp_${id}`, country, now); if (t) out.push(t);
      }
    } catch { /* a cut stream keeps what was read */ } finally { rl.close(); body.destroy(); }
    return out;
  }
  return out;
}

/** Daily: Contracts Finder; weekly per publication, a few a day: the registry. Free, no AI. */
export async function collectOpenTenders(ctx: AgentContext, perRun = 3): Promise<Record<string, number>> {
  const st = (await ctx.getState<{ tendersDay?: string; registryDone?: Record<string, string> }>()) ?? {};
  const today = ctx.now.toISOString().slice(0, 10); const out: Record<string, number> = {};
  if (st.tendersDay !== today) {
    const since = new Date(ctx.now.getTime() - 7 * 86_400_000).toISOString().slice(0, 19);
    let url: string | null = `https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search?stages=tender&publishedFrom=${since}&size=100`; let n = 0;
    for (let page = 0; url && page < 10; page++) { const r = await crawlerGet(url, 8_000_000, 30_000); if (!r || r.status >= 400) break; let d: any; try { d = JSON.parse(r.text); } catch { break; } n += await save(ctx, parseContractsFinderTenders(d, ctx.now)); url = d.links?.next ?? null; }
    out.contracts_finder_tender = n;
  }
  const done = { ...(st.registryDone ?? {}) }; const weekAgo = new Date(ctx.now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
  const due = REGISTRY_PUBLICATIONS.filter((p) => canEmailCountry(p.country) && !(done[p.id] && done[p.id]! > weekAgo)).slice(0, perRun);
  for (const p of due) { out[`ocp_${p.id}`] = await save(ctx, await readRegistryPublication(p.id, p.country, ctx.now)); done[p.id] = today; }
  await ctx.setState({ tendersDay: today, registryDone: done });
  return out;
}

/**
 * World Bank procurement notices (search.worldbank.org procnotices API; dataset licence CC BY 4.0, checked 27 Dec 2026).
 * Coordinator 27 Dec: the FIRST runs are read-only. Up to 30 open goods notices a day with a published procurement email are
 * saved as status 'skipped' with a "sample" note, so promoteOpenTenders never turns them into leads and nobody is emailed.
 * Emailing from this source is a separate, later change after the sample is read.
 */
export const WORLD_BANK_URL = 'https://search.worldbank.org/api/v2/procnotices?format=json&rows=100&os=0&srt=submission_date&order=desc&notice_type_exact=Invitation%20for%20Bids'
  + '&fl=id,notice_type,notice_status,submission_deadline_date,project_ctry_name,project_id,bid_reference_no,bid_description,procurement_group,procurement_method_name,contact_email,contact_organization,contact_ctry_name,submission_date';
export const WORLD_BANK_SAMPLE_PER_DAY = 30;

export interface WorldBankRead { fetched: number; goods: number; open: number; withEmail: number; kept: OpenTender[] }

/** Open goods notices (closing 3+ days ahead) with the procurement email published in the notice. */
export function parseWorldBankNotices(d: any, now: Date): WorldBankRead {
  const list: any[] = Array.isArray(d?.procnotices) ? d.procnotices : []; const out: WorldBankRead = { fetched: list.length, goods: 0, open: 0, withEmail: 0, kept: [] };
  for (const n of list) {
    if (String(n?.procurement_group ?? '').toUpperCase() !== 'GO') continue; out.goods++;
    if (n.notice_status && String(n.notice_status).toLowerCase() !== 'published') continue;
    const end = n.submission_deadline_date ? new Date(n.submission_deadline_date) : null;
    if (!end || isNaN(end.getTime()) || end.getTime() < now.getTime() + 3 * 86_400_000) continue; out.open++;
    const email = String(n.contact_email ?? '').split(/[\s,;]+/)[0]!.trim().toLowerCase();
    const ok = /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) && !NOT_BUYER_MAIL.test(email.split('@')[1] ?? '') && !/^(no-?reply|donotreply)/.test(email);
    if (!ok) continue; out.withEmail++;
    const title = clean(n.bid_description, 200); if (!title || !n.id) continue;
    out.kept.push({ source: 'worldbank', externalId: clean(n.id, 60), country: parseCountry(String(n.project_ctry_name ?? '')) ?? parseCountry(String(n.contact_ctry_name ?? '')),
      buyerName: clean(n.contact_organization, 160) || null, title, category: 'goods', trade: clean(n.procurement_method_name, 120) || null, value: null, currency: null,
      closesAt: end.toISOString(), publishedOn: day(n.submission_date), noticeUrl: `https://projects.worldbank.org/en/projects-operations/procurement-detail/${encodeURIComponent(clean(n.id, 60))}`,
      contactEmail: email });
  }
  return out;
}

/** Read-only sample: saves kept notices as 'skipped' with why each would or would not become a lead. Emails nobody. */
export async function sampleWorldBank(ctx: AgentContext): Promise<Record<string, number> | null> {
  const st = (await ctx.getState<{ worldBankDay?: string }>()) ?? {}; const today = ctx.now.toISOString().slice(0, 10);
  if (st.worldBankDay === today) return null;
  const r = await crawlerGet(WORLD_BANK_URL, 8_000_000, 30_000);
  await ctx.setState({ worldBankDay: today });
  if (!r || r.status >= 400) return { fetched: 0, failed: 1 };
  let d: any; try { d = JSON.parse(r.text); } catch { return { fetched: 0, failed: 1 }; }
  const read = parseWorldBankNotices(d, ctx.now); let saved = 0, wouldLead = 0;
  for (const x of read.kept) {
    if (saved >= WORLD_BANK_SAMPLE_PER_DAY) break;
    const banned = excludedTrade(`${x.title} ${x.trade ?? ''}`); const host = x.contactEmail!.split('@')[1]!;
    const seen = await ctx.db.query(`SELECT 1 WHERE EXISTS (SELECT 1 FROM buyer_prospects WHERE host=$1) OR EXISTS (SELECT 1 FROM outreach_suppressions WHERE email=$2)
        OR EXISTS (SELECT 1 FROM owner_outbox WHERE lower(split_part(to_email, '@', 2))=$1) OR NOT ${notHeldEmailSql('$2')}`, [host, x.contactEmail]);
    const why = !canEmailCountry(x.country) ? `country ${x.country ?? '?'} not emailed` : banned ? `excluded trade: ${banned}` : localServiceTender(x) ? 'local service or works'
      : seen.rowCount ? 'buyer already a lead, contacted or held' : null;
    const ins = await ctx.db.query(`INSERT INTO open_tenders (source, external_id, country_code, buyer_name, title, category, trade, value, currency, closes_at, published_on, notice_url, contact_email, status, note)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'skipped',$14) ON CONFLICT (source, external_id) DO NOTHING`,
      [x.source, x.externalId, x.country, x.buyerName, x.title, x.category, x.trade, x.value, x.currency, x.closesAt, x.publishedOn, x.noticeUrl, x.contactEmail,
       `World Bank sample, read-only: ${why ?? 'would be a lead'}`]);
    if (ins.rowCount) { saved++; if (!why) wouldLead++; }
  }
  return { fetched: read.fetched, goods: read.goods, open: read.open, withEmail: read.withEmail, saved, wouldLead };
}

/** Open tenders → "asked now" buyer leads: one per buyer organisation (email domain), only while still open. */
/**
 * 23 Dec audit: 5 of 9 tender emails were local services an overseas sourcing desk can't deliver (litter-bin emptying, taxi
 * passenger assistants, electrical rewiring, recycling collection, an economic study). Tenders for on-site services, works
 * and studies are skipped; goods and equipment tenders stay.
 */
export const LOCAL_SERVICE_RE = /\b(emptying|collection services?|cleaning|caretak|grounds maintenance|landscap|grass cutting|gritting|winter maintenance|rewir|re-?roof|refurbish|decorat|repairs? and maintenance|maintenance (services?|works?|contract)|installation works?|construction works?|civil works|building works|highways? works|structural investigation|site investigation|demolition|taxis?|passenger assist|home to school transport|transport services?|bus services?|minibus|escort|care services?|home care|domiciliary|supported living|foster|advocacy|counselling|catering services?|meals on wheels|security services?|guarding|cctv monitoring|waste (collection|management services?)|recycling (collection|services?)|study|studies|consultanc|evaluation of|research into|survey(s|ing)?\b|feasibility|audit services?|legal services?|recruitment services?|training services?|staffing|agency workers?|interpret|translation services?|events? management|venue hire)/i;
export const localServiceTender = (t: { title?: string | null; category?: string | null }) => LOCAL_SERVICE_RE.test(`${t.title ?? ''} ${t.category ?? ''}`);

export async function promoteOpenTenders(ctx: AgentContext, limit = 50): Promise<number> {
  const rows = (await ctx.db.query(`SELECT * FROM open_tenders WHERE status='new' AND closes_at > now() + interval '3 days' ORDER BY created_at LIMIT $1`, [limit])).rows;
  let n = 0;
  for (const t of rows) {
    if (localServiceTender(t)) { await ctx.db.query(`UPDATE open_tenders SET status='skipped', note='local service or works: we source goods and equipment' WHERE id=$1`, [t.id]); continue; }
    const host = String(t.contact_email).split('@')[1]!.toLowerCase();
    const seen = await ctx.db.query(`SELECT 1 WHERE EXISTS (SELECT 1 FROM buyer_prospects WHERE host=$1) OR EXISTS (SELECT 1 FROM outreach_suppressions WHERE email=$2)
        OR EXISTS (SELECT 1 FROM owner_outbox WHERE lower(split_part(to_email, '@', 2))=$1) OR NOT ${notHeldEmailSql('$2')}`, [host, t.contact_email]);
    if (seen.rowCount) { await ctx.db.query(`UPDATE open_tenders SET status='skipped', note='buyer already a lead or contacted' WHERE id=$1`, [t.id]); continue; }
    const p = await ctx.db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, needs, contact_email, contact_source, discovered_by, audience,
        need_level, need_product, need_source_url, need_seen_on, tender_id)
      VALUES ($1,$2,$3,$4,'public tenders',$5,$6,$7,'A37-tender','buyer','asked',$8,$9,$10,$11) ON CONFLICT (host) DO NOTHING RETURNING id`,
      [t.buyer_name || host, `https://${host}`, host, t.country_code, [String(t.title).slice(0, 80)], t.contact_email, t.notice_url ?? `https://${host}`,
       String(t.title).slice(0, 200), t.notice_url, t.published_on, t.id]);
    if (p.rowCount) { n++; await ctx.db.query(`UPDATE open_tenders SET status='prospect', buyer_prospect_id=$2 WHERE id=$1`, [t.id, p.rows[0].id]); }
    else await ctx.db.query(`UPDATE open_tenders SET status='skipped', note='buyer already a lead' WHERE id=$1`, [t.id]);
  }
  return n;
}
