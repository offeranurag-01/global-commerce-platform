import type pg from 'pg';
import { parseCsv, type CommissionRow } from '@gacp/core';

/**
 * Awin Publisher API (https://help.awin.com/apidocs) and product feed list.
 * Credentials only from env: AWIN_API_TOKEN (OAuth token from ui.awin.com/awin-api),
 * AFF_AWIN (publisher id, also used in tracked links), AWIN_FEED_KEY (product feed key).
 * Joined advertisers become programmes named "Awin: <advertiser>" with a cread.php template;
 * the publisher id stays in AFF_AWIN and the feed key stays in AWIN_FEED_KEY (feed URLs hold a placeholder).
 */
export const AWIN_API = 'https://api.awin.com';
export const AWIN_FEEDLIST = 'https://ui.awin.com/productdata-darwin-download/publisher';
export const AWIN_LINK_HOSTS = ['awin1.com'];
export const AWIN_FEED_KEY_PLACEHOLDER = '{env:AWIN_FEED_KEY}';

export interface AwinConfig { token: string; publisherId: string; feedKey: string | null; api: string; feedList: string }
export function awinConfig(env: Record<string, string | undefined>): AwinConfig | null {
  const pid = env.AFF_AWIN?.trim();
  if (!env.AWIN_API_TOKEN || !pid || !/^\d{1,12}$/.test(pid)) return null;
  return { token: env.AWIN_API_TOKEN, publisherId: pid, feedKey: awinFeedKeyFrom(env.AWIN_FEED_KEY), api: env.AWIN_API_BASE ?? AWIN_API, feedList: env.AWIN_FEEDLIST_BASE ?? AWIN_FEEDLIST };
}

/** Accepts the bare key or a pasted feed-list / feed download URL, and returns just the key. */
export function awinFeedKeyFrom(v: string | undefined): string | null {
  const s = v?.trim();
  if (!s) return null;
  if (!s.includes('/')) return s;
  const m = s.match(/\/apikey\/([A-Za-z0-9]+)/) ?? s.match(/\/publisher\/\d+\/([A-Za-z0-9]+)\//);
  return m ? m[1]! : null;
}

function scrub(s: string, c: AwinConfig) {
  let out = s.replaceAll(c.token, '***');
  if (c.feedKey) out = out.replaceAll(c.feedKey, '***');
  return out.replace(/\b[a-f0-9]{32}\b/gi, '***'); // any key-shaped value echoed back
}

async function get(c: AwinConfig, url: string, auth: boolean): Promise<Response> {
  const res = await fetch(url, { headers: { Accept: auth ? 'application/json' : 'text/csv', ...(auth ? { Authorization: `Bearer ${c.token}` } : {}) }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(scrub(`${res.status} ${(await res.text()).slice(0, 200)}`, c));
  return res;
}

export interface AwinProgramme { id: number; name: string; displayUrl?: string; clickThroughUrl?: string; currencyCode?: string; primaryRegion?: { countryCode?: string; name?: string }; primarySector?: string; validDomains?: { domain: string }[] }
export async function awinJoinedProgrammes(c: AwinConfig): Promise<AwinProgramme[]> {
  const r = await get(c, `${c.api}/publishers/${c.publisherId}/programmes?relationship=joined`, true);
  return (await r.json()) as AwinProgramme[];
}

export interface AwinTxn { id: number; advertiserId: number; commissionStatus: string; commissionAmount?: { amount: number; currency: string } | null; saleAmount?: { amount: number; currency: string } | null; transactionDate: string; clickRefs?: { clickRef?: string | null } | null; paidToPublisher?: boolean }
const fmt = (d: Date) => d.toISOString().slice(0, 19);
/** Transactions whose transaction OR validation date is in the last `days` (≤ 31, Awin's limit), merged by id. */
export async function awinRecentTransactions(c: AwinConfig, now: Date, days = 31): Promise<AwinTxn[]> {
  const start = new Date(now.getTime() - Math.min(days, 31) * 86400_000);
  const byId = new Map<number, AwinTxn>();
  for (const dateType of ['transaction', 'validation']) {
    const r = await get(c, `${c.api}/publishers/${c.publisherId}/transactions/?startDate=${fmt(start)}&endDate=${fmt(now)}&timezone=UTC&dateType=${dateType}`, true);
    for (const t of (await r.json()) as AwinTxn[]) byId.set(t.id, t);
  }
  return [...byId.values()];
}

export function mapAwinStatus(t: AwinTxn): CommissionRow['status'] | null {
  switch (t.commissionStatus) {
    case 'pending': return 'pending';
    case 'approved': return t.paidToPublisher ? 'paid' : 'approved';
    case 'declined': case 'deleted': return 'reversed';
    default: return null;
  }
}

/** Groups transactions by advertiser (awinmid) as commission rows. */
export function awinToCommissions(txns: AwinTxn[]): { byAdvertiser: Map<number, CommissionRow[]>; skipped: number } {
  const byAdvertiser = new Map<number, CommissionRow[]>(); let skipped = 0;
  for (const t of txns) {
    const status = mapAwinStatus(t); const amt = t.commissionAmount?.amount;
    if (!status || amt == null || !Number.isFinite(Number(amt))) { skipped++; continue; }
    const row: CommissionRow = { transactionId: String(t.id), status, amount: Number(amt), currency: (t.commissionAmount!.currency || 'GBP').toUpperCase(),
      saleAmount: t.saleAmount?.amount == null ? null : Number(t.saleAmount.amount), eventAt: new Date(t.transactionDate), subId: t.clickRefs?.clickRef || null };
    const list = byAdvertiser.get(t.advertiserId) ?? []; list.push(row); byAdvertiser.set(t.advertiserId, list);
  }
  return { byAdvertiser, skipped };
}

export interface AwinFeedRow { advertiserId: number; advertiserName: string; region: string; membership: string; feedId: string; feedName: string; language: string; products: number; url: string }
/** The publisher's feed list (CSV). The key is in the request path, so it never appears in returned rows: URLs are rewritten to the placeholder. */
export async function awinFeedList(c: AwinConfig): Promise<AwinFeedRow[]> {
  if (!c.feedKey) throw new Error('AWIN_FEED_KEY not set');
  const r = await get(c, `${c.feedList}/${c.publisherId}/${c.feedKey}/1/feedList`, false);
  return parseAwinFeedList(await r.text(), c.feedKey);
}
export function parseAwinFeedList(csv: string, feedKey: string): AwinFeedRow[] {
  return parseCsv(csv).map((r) => {
    const g = (k: string) => (Object.entries(r).find(([h]) => h.trim().toLowerCase() === k.toLowerCase())?.[1] ?? '').trim();
    return { advertiserId: Number(g('Advertiser ID')), advertiserName: g('Advertiser Name'), region: g('Primary Region'), membership: g('Membership Status').toLowerCase(),
      feedId: g('Feed ID'), feedName: g('Feed Name'), language: g('Language'), products: Number(g('No of products')) || 0, url: g('URL').replaceAll(feedKey, AWIN_FEED_KEY_PLACEHOLDER) };
  }).filter((f) => f.advertiserId && f.feedId && f.url.startsWith('https://'));
}

const host = (u?: string) => { try { return u ? new URL(u).hostname.replace(/^www\./, '').toLowerCase() : null; } catch { return null; } };
export function awinTemplate(mid: number) { return `https://www.awin1.com/cread.php?awinmid=${mid}&awinaffid={publisherId}&ued={encodedUrl}`; }

/**
 * Upserts one programme + link template per joined advertiser. Joined = approved relationship.
 * Advertisers that are no longer joined are suspended (A19 then hides their offers). Admin-suspended or rejected rows are left alone.
 */
export async function syncAwinProgrammes(db: pg.Pool, list: AwinProgramme[]): Promise<{ joined: number; created: number; suspended: number }> {
  let created = 0;
  const mids: number[] = [];
  for (const p of list) {
    mids.push(p.id);
    const hosts = [...new Set([...(p.validDomains ?? []).map((d) => host(d.domain.includes('://') ? d.domain : `https://${d.domain}`)), host(p.displayUrl)].filter((h): h is string => !!h))];
    const cc = /^[A-Z]{2}$/.test(p.primaryRegion?.countryCode ?? '') ? p.primaryRegion!.countryCode! : null;
    const country = cc && (await db.query(`SELECT 1 FROM countries WHERE code=$1`, [cc])).rowCount ? cc : null;
    const cur = /^[A-Z]{3}$/.test(p.currencyCode ?? '') ? p.currencyCode! : null;
    const existing = (await db.query(`SELECT id, status FROM affiliate_programmes WHERE checks->>'awin_mid' = $1`, [String(p.id)])).rows[0];
    let id: string;
    if (existing) {
      id = existing.id;
      await db.query(`UPDATE affiliate_programmes SET programme_url=$2, payout_currency=coalesce($3, payout_currency), api_available=true,
          countries = CASE WHEN $4::char(2) IS NULL THEN countries ELSE ARRAY[$4::char(2)] END,
          status = CASE WHEN status IN ('suspended','rejected','integrated') AND NOT (status='suspended' AND checks->>'awin_auto_suspended'='true') THEN status ELSE 'approved' END,
          checks = (checks - 'awin_auto_suspended') || jsonb_build_object('awin_sector', $5::text), updated_at=now() WHERE id=$1`,
        [id, p.displayUrl ?? null, cur, country, p.primarySector ?? null]);
    } else {
      const name = `Awin: ${p.name}`.slice(0, 200);
      const r = await db.query(`INSERT INTO affiliate_programmes (name, kind, status, programme_url, payout_currency, countries, api_available, checks)
          VALUES ($1,'network','approved',$2,$3, CASE WHEN $4::char(2) IS NULL THEN '{}'::char(2)[] ELSE ARRAY[$4::char(2)] END, true,
                  jsonb_build_object('integration','awin','awin_mid',$5::text,'awin_sector',$6::text))
        ON CONFLICT (name) DO UPDATE SET checks = affiliate_programmes.checks || jsonb_build_object('integration','awin','awin_mid',$5::text) RETURNING id`,
        [name, p.displayUrl ?? null, cur, country, String(p.id), p.primarySector ?? null]);
      id = r.rows[0].id; created++;
    }
    if (hosts.length) {
      await db.query(`INSERT INTO affiliate_link_templates (programme_id, country_code, template, allowed_hosts, publisher_id_ref, sub_id_param)
          VALUES ($1, NULL, $2, $3, 'AFF_AWIN', 'clickref')
        ON CONFLICT (programme_id, country_code) DO UPDATE SET template=EXCLUDED.template, allowed_hosts=EXCLUDED.allowed_hosts, publisher_id_ref='AFF_AWIN', sub_id_param='clickref'`,
        [id, awinTemplate(p.id), hosts.slice(0, 200)]);
    }
  }
  const gone = await db.query(`UPDATE affiliate_programmes SET status='suspended', checks = checks || '{"awin_auto_suspended":true}'::jsonb, updated_at=now()
      WHERE checks->>'integration'='awin' AND status IN ('approved','integrated','provisional') AND NOT (checks->>'awin_mid' = ANY($1::text[]))`, [mids.map(String)]);
  return { joined: list.length, created, suspended: gone.rowCount ?? 0 };
}

/** Registers each joined advertiser's feed (key kept in env via placeholder). Feeds of advertisers not joined are disabled. */
export async function syncAwinFeeds(db: pg.Pool, feeds: AwinFeedRow[]): Promise<{ registered: number; updated: number; disabled: number }> {
  const out = { registered: 0, updated: 0, disabled: 0 };
  const progs = new Map<string, { id: string; country: string | null; currency: string | null; live: boolean }>((await db.query(
    `SELECT id, checks->>'awin_mid' mid, countries[1] country, payout_currency currency, status IN ('approved','integrated','provisional') live FROM affiliate_programmes WHERE checks->>'integration'='awin'`)).rows.map((r) => [r.mid, r]));
  const fallbackCountry = (await db.query(`SELECT code FROM countries WHERE code='GB'`)).rows[0]?.code ?? (await db.query(`SELECT code FROM countries ORDER BY code LIMIT 1`)).rows[0].code;
  // One query for existing Awin feeds; rows for advertisers we are not joined to cost no queries.
  const have = new Map<string, string>((await db.query(`SELECT name, id FROM product_feeds WHERE name LIKE 'Awin feed %'`)).rows.map((r) => [r.name, r.id]));
  for (const f of feeds) {
    const p = progs.get(String(f.advertiserId));
    const name = `Awin feed ${f.feedId}`;
    const existing = have.has(name) ? { id: have.get(name)! } : undefined;
    if (!p && !existing) continue;
    const usable = !!p && p.live && (f.membership === 'active' || f.membership === 'joined');
    if (!usable) {
      if (existing) { const r = await db.query(`UPDATE product_feeds SET enabled=false WHERE id=$1 AND enabled`, [existing.id]); out.disabled += r.rowCount ?? 0; }
      continue;
    }
    const country = p.country ?? (/^[A-Z]{2}$/.test(f.region) ? f.region : fallbackCountry);
    const currency = p.currency ?? (await db.query(`SELECT currency_code FROM countries WHERE code=$1`, [country])).rows[0]?.currency_code ?? 'GBP';
    if (existing) {
      await db.query(`UPDATE product_feeds SET url=$2, programme_id=$3, enabled=true WHERE id=$1`, [existing.id, f.url, p.id]); out.updated++;
    } else {
      await db.query(`INSERT INTO product_feeds (name, merchant_name, programme_id, model, format, url, country_code, default_currency, links_are_tracked, usage_authorisation, image_usage_rights, max_rows_per_run)
        VALUES ($1,$2,$3,'affiliate','csv',$4,$5,$6,true,$7,$8,150)`,
        [name, f.advertiserName.slice(0, 200), p.id, f.url, country, currency,
         `Awin programme joined (advertiser ${f.advertiserId}); feed supplied to our publisher account through the Awin feed list`,
         'Advertiser-supplied images in the Awin feed, used only to promote that advertiser']);
      out.registered++;
    }
  }
  if (out.registered + out.updated > 0) {
    // A06's requirement: an authorised feed now exists
    await db.query(`INSERT INTO system_settings (key, value) VALUES ('satisfied_requirements', jsonb_build_array($1::text))
      ON CONFLICT (key) DO UPDATE SET value = CASE WHEN system_settings.value ? $1 THEN system_settings.value ELSE system_settings.value || jsonb_build_array($1::text) END`, ['at least one authorised product feed configured']);
  }
  return out;
}

/**
 * Commission rates for joined advertisers (Awin programmedetails → commissionRange). Stores the LOWEST percentage as the
 * programme's commission_rate (conservative; used only for internal scoring, never shown as a promise). Max 15 calls a run.
 */
export async function syncAwinCommissionRates(db: pg.Pool, c: AwinConfig, max = 15): Promise<{ checked: number; updated: number }> {
  const rows = (await db.query(`SELECT id, checks->>'awin_mid' mid FROM affiliate_programmes WHERE checks ? 'awin_mid' AND status IN ('approved','integrated')
      AND (commission_rate IS NULL AND coalesce((checks->>'awin_commission_checked_at')::timestamptz, 'epoch') < now() - interval '7 days') LIMIT $1`, [max])).rows;
  let updated = 0;
  for (const r of rows) {
    try {
      const d = (await (await get(c, `${c.api}/publishers/${c.publisherId}/programmedetails?advertiserId=${encodeURIComponent(r.mid)}`, true)).json()) as
        { commissionRange?: { min?: number; max?: number; type?: string }[] };
      const pct = (d.commissionRange ?? []).filter((x) => x.type === 'percentage' && Number(x.min) > 0).map((x) => Number(x.min));
      const flat = (d.commissionRange ?? []).filter((x) => x.type !== 'percentage');
      const desc = (d.commissionRange ?? []).map((x) => x.type === 'percentage' ? `${x.min}–${x.max}%` : `${x.min}–${x.max} flat`).join(', ').slice(0, 200) || null;
      await db.query(`UPDATE affiliate_programmes SET commission_rate=coalesce($2, commission_rate), commission_desc=coalesce($3, commission_desc),
          checks = checks || jsonb_build_object('awin_commission_checked_at', now()::text) WHERE id=$1`, [r.id, pct.length ? Math.min(...pct) / 100 : null, desc]);
      if (pct.length || flat.length) updated++;
    } catch {
      await db.query(`UPDATE affiliate_programmes SET checks = checks || jsonb_build_object('awin_commission_checked_at', now()::text) WHERE id=$1`, [r.id]);
    }
  }
  return { checked: rows.length, updated };
}
