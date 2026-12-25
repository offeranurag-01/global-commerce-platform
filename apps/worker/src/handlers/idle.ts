/**
 * Agents started on 15 Dec 2026 ("start idle agents") that need no new owner keys:
 * - A08 Competitor Research: price position from data we are permitted to hold (partner feed offers + our price history). No scraping.
 * - A13 Product Image Management: checks image links, removes dead ones, fills alt text. Images are not copied or stored.
 * - A16 Affiliate Discovery: programmes we have NOT joined yet, from the Awin and Admitad APIs we are already authorised on,
 *   ranked for the US market where the catalogue is thinnest. Suggestions only: the owner joins (programme terms).
 * - A18 Affiliate Approval Monitor: reads only the sender, subject and date of recent emails in the business mailbox
 *   (same Hostinger login as SMTP) and turns partner emails into owner actions. Email content is untrusted: nothing is
 *   changed automatically because of an email.
 */
import { awinConfig, admitadConfig, admitadToken, admitadWebsite } from '@gacp/db';
import type { AgentHandler } from '../context.js';
import { affiliateMarketOfTheDay } from './signals.js';
import { saveProspects } from './procurement.js';
import { recordOutreachReply, recordBounceReport } from './outreach.js';
import { recordBuyerReply } from './buyer-outreach.js';
import { isCreatorApplication, recordCreatorApplication } from './creator-applications.js';
import { alertNewReplies, alertNewRequests, extractPlainText, isAutoReply, isReportSender, hasAutoReplyHeaders, stripQuoted, purgeAutoReplies } from './owner-alerts.js';
import { queueReplySearches, runReplySearches } from './reply-supplier-search.js';
import { createRequire } from 'node:module';

type ImapFlowCtor = typeof import('imapflow').ImapFlow;
const ctorOf = (m: any): ImapFlowCtor | undefined => {
  // Read each shape lazily: some loaders throw on a missing export (vitest mocks without a default).
  const get = (f: () => unknown) => { try { return f(); } catch { return undefined; } };
  for (const f of [() => m?.ImapFlow, () => m?.default?.ImapFlow, () => m?.default?.default?.ImapFlow, () => m?.default]) { const c = get(f); if (typeof c === 'function') return c as ImapFlowCtor; }
  return undefined;
};

/**
 * Loads the IMAP client. On Hostinger the ESM import of this CommonJS package gave no usable export (A18 failed every run on
 * 21 Dec, so supplier and buyer replies were never read). Falls back to require(), which returns module.exports as published.
 */
export async function loadImapFlow(): Promise<ImapFlowCtor> {
  const tried: string[] = [];
  try { const m = await import('imapflow'); const c = ctorOf(m); if (c) return c; tried.push(`import keys ${Object.keys(m as object).join(',') || 'none'}`); }
  catch (e) { tried.push(`import ${(e as Error).message.slice(0, 120)}`); }
  try { const m = createRequire(import.meta.url)('imapflow'); const c = ctorOf(m); if (c) return c; tried.push(`require keys ${Object.keys(m ?? {}).join(',') || 'none'}`); }
  catch (e) { tried.push(`require ${(e as Error).message.slice(0, 120)}`); }
  throw new Error(`imapflow module could not be loaded on this host (${tried.join('; ')})`);
}

export const competitorResearch: AgentHandler = async (ctx) => {
  // Spread between partner offers for the same product in the same market + real drop vs its own 30-day high.
  const r = await ctx.db.query(`WITH spread AS (
      SELECT product_id, max((mx - mn) / NULLIF(mx, 0)) s FROM (
        SELECT product_id, min(price) mn, max(price) mx FROM offers
         WHERE status='active' AND price > 0 AND NOT is_synthetic GROUP BY product_id, country_code, currency_code HAVING count(*) >= 2) o
       GROUP BY product_id),
    calc AS (
      SELECT p.id, round(least(1, greatest(coalesce(sp.s, 0) / 0.2, coalesce(p.deal_pct, 0) / 30.0))::numeric, 3) v
        FROM products p LEFT JOIN spread sp ON sp.product_id = p.id
       WHERE p.status IN ('active','research','pending') AND (sp.s IS NOT NULL OR p.deal_pct IS NOT NULL OR p.competitive_position IS NOT NULL))
    UPDATE products p SET competitive_position = c.v FROM calc c
     WHERE p.id = c.id AND p.competitive_position IS DISTINCT FROM c.v RETURNING p.id`);
  const withData = Number((await ctx.db.query(`SELECT count(*) n FROM products WHERE competitive_position > 0`)).rows[0].n);
  return { updated: r.rowCount ?? 0, productsWithCompetitiveData: withData, source: 'partner feed offers + price_history (no scraping)' };
};

export const productImages: AgentHandler = async (ctx) => {
  const alt = await ctx.db.query(`UPDATE product_images i SET alt_text = left(p.title, 200) FROM products p WHERE p.id=i.product_id AND (i.alt_text IS NULL OR i.alt_text = '')`);
  const rows = (await ctx.db.query(`SELECT id, url FROM product_images WHERE checked_at IS NULL OR checked_at < now() - interval '7 days' ORDER BY checked_at NULLS FIRST LIMIT $1`,
    [Number(ctx.env.IMAGE_CHECKS_PER_RUN ?? 60)])).rows;
  let ok = 0, removed = 0, unreachable = 0;
  for (const r of rows) {
    let status = 'ok';
    try {
      const res = await fetch(r.url, { headers: { Range: 'bytes=0-1023', 'User-Agent': 'BuySenseImageCheck/1.0' }, redirect: 'follow', signal: AbortSignal.timeout(8000) });
      const type = res.headers.get('content-type') ?? '';
      if (res.status === 404 || res.status === 410 || (res.ok && type && !type.startsWith('image/'))) status = `dead ${res.status} ${type.slice(0, 40)}`;
      else if (!res.ok && res.status !== 206) status = `http ${res.status}`;
      await res.body?.cancel().catch(() => {});
    } catch (e) { status = `unreachable: ${String((e as Error).message).slice(0, 80)}`; }
    if (status.startsWith('dead')) { await ctx.db.query(`DELETE FROM product_images WHERE id=$1`, [r.id]); removed++; }
    else { await ctx.db.query(`UPDATE product_images SET checked_at=now(), check_status=$2 WHERE id=$1`, [r.id, status]); if (status === 'ok') ok++; else unreachable++; }
  }
  const without = Number((await ctx.db.query(`SELECT count(*) n FROM products p WHERE p.status='active' AND NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id=p.id)`)).rows[0].n);
  return { checked: rows.length, ok, removedDead: removed, unreachable, altTextFilled: alt.rowCount ?? 0, liveProductsWithoutImage: without };
};

export const affiliateDiscovery: AgentHandler = async (ctx) => {
  const market = await affiliateMarketOfTheDay(ctx); // owner 22 Dec: every country in turn, not only the US
  const candidates: { network: string; name: string; id: string; region: string; sector?: string; link: string }[] = [];
  const notes: string[] = [];
  const aw = awinConfig(ctx.env);
  if (aw) {
    try {
      const res = await fetch(`${aw.api}/publishers/${aw.publisherId}/programmes?relationship=notjoined&countryCode=${market}`, { headers: { Authorization: `Bearer ${aw.token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`Awin ${res.status}`);
      const list = (await res.json()) as { id: number; name: string; primaryRegion?: { countryCode?: string }; primarySector?: string }[];
      for (const p of list.slice(0, 300)) candidates.push({ network: 'Awin', name: p.name, id: String(p.id), region: p.primaryRegion?.countryCode ?? market, sector: p.primarySector, link: `https://ui.awin.com/merchant-profile/${p.id}` });
    } catch (e) { notes.push(`Awin: ${String((e as Error).message).slice(0, 120)}`); }
  } else notes.push('Awin not configured');
  const ad = admitadConfig(ctx.env);
  // A17 joins suitable Admitad programmes itself (owner decision 15 Dec), so they are not listed for the owner.
  if ((ctx.env.AUTOMATIC_APPLICATIONS_ENABLED ?? '').toLowerCase() !== 'false' && ad) notes.push('Admitad: joined automatically by A17');
  else if (ad) {
    try {
      const token = await admitadToken(ad); const site = await admitadWebsite(ad, token);
      const u = new URL(`${ad.api}/advcampaigns/website/${site.id}/`); u.searchParams.set('limit', '500');
      const res = await fetch(u, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`Admitad ${res.status}`);
      const list = ((await res.json()) as { results?: { id: number; name: string; connection_status?: string; connected?: boolean; regions?: { region: string }[] }[] }).results ?? [];
      for (const p of list) {
        if (p.connected || p.connection_status === 'active' || p.connection_status === 'pending') continue;
        const regions = (p.regions ?? []).map((r) => r.region);
        if (regions.length && !regions.includes(market) && !regions.includes('00')) continue;
        candidates.push({ network: 'Admitad', name: p.name, id: String(p.id), region: regions.join(',') || 'any', link: `https://store.admitad.com/en/webmaster/websites/${site.id}/offers/${p.id}/` });
      }
    } catch (e) { notes.push(`Admitad: ${String((e as Error).message).slice(0, 120)}`); }
  } else notes.push('Admitad not configured');
  // Retail sectors first (they bring product feeds); the rest after.
  const retail = /retail|fashion|home|electronic|sport|beauty|garden|toys|pets|department|shopping/i;
  candidates.sort((a, b) => Number(retail.test(b.sector ?? b.name)) - Number(retail.test(a.sector ?? a.name)));
  const top = candidates.slice(0, 15);
  // Shared pipeline (owner mandate 17 Dec 2026): every candidate is a prospect until the network shows it joined.
  const added = await saveProspects(ctx.db, 'A16', candidates.slice(0, 300).map((c) => ({ kind: 'affiliate_programme' as const, name: c.name, website: c.link, network: c.network, networkId: c.id,
    key: `${c.network}:${c.id}`, country: c.region.length === 2 ? c.region : null, categories: c.sector ? [c.sector] : [], sourceUrl: c.link })));
  await ctx.setState({ market, candidates: candidates.slice(0, 100), at: ctx.now.toISOString() });
  if (top.length) await ctx.ownerAction({ kind: 'agreement', service: 'affiliate', urgency: 'normal',
    title: `${candidates.length} ${market} affiliate programmes you can join (top ${top.length} listed)`,
    reason: top.map((c) => `${c.network}: ${c.name}${c.sector ? ` (${c.sector})` : ''} ${c.link}`).join('\n').slice(0, 1900),
    recommendedResponse: 'Open each link, read the programme terms and press Join/Apply yourself. Approved programmes and their feeds are picked up automatically.',
    dedupeKey: `a16-${market}-${ctx.now.toISOString().slice(0, 10)}` });
  return { market, candidates: candidates.length, listed: top.length, prospectsAdded: added, notes };
};

const NETWORKS: [RegExp, string][] = [[/awin\.com|zanox/i, 'Awin'], [/admitad|mitgo/i, 'Admitad'], [/amazon\./i, 'Amazon'], [/(^|\.)cj\.com|commission junction/i, 'CJ Affiliate'],
  [/cjdropshipping/i, 'CJdropshipping'], [/impact\.com/i, 'impact.com'], [/cuelinks/i, 'Cuelinks'], [/earnkaro/i, 'EarnKaro'], [/printful/i, 'Printful'], [/printify/i, 'Printify'], [/paypal/i, 'PayPal'],
  [/shareasale/i, 'ShareASale'], [/rakuten/i, 'Rakuten'], [/partnerize/i, 'Partnerize']];
const SIGNAL: [RegExp, string][] = [[/declin|reject|unfortunately|not been approved|unable to approve/i, 'declined?'], [/approv|accepted|welcome|congratulations|you.?re in|joined/i, 'approved?'],
  [/action required|verify|verification|tax|w-8|payment details|bank|kyc|document/i, 'needs action']];

/** Subjects that delivery reports use (never a reply: a subject starting "Re:" or "Fwd:" is not one). */
const BOUNCE_SUBJECT = /^\s*(undeliver(able|ed)|undelivered mail|delivery (status notification|failure|has failed|failed|incomplete)|mail delivery (failed|failure|subsystem)|returned mail|failure notice|non.?delivery|message not delivered|delivery notification: delivery has failed|your message (couldn.?t|could not|wasn.?t) be(en)? delivered|mail system error|nondeliverable|retour|unzustellbar|no entregado)/i;
const BOUNCE_SENDER_NAME = /^\s*(mail delivery (subsystem|system|service)|microsoft outlook|mailer.?daemon|postmaster|mail administrator|mail system)\b/i;

/** 24 Dec: a delivery report, by its sender address, its sender's name or its subject. A person's reply is never one:
 *  its subject starts "Re:" and its sender is a person. The report is then still checked for a permanent failure of an
 *  address we emailed (recordBounceReport) before anything is counted. */
export function isBounceNotice(addr: string, name: string, subject: string): boolean {
  if (/mailer-daemon|postmaster|mail-daemon|mailerdaemon/i.test(addr)) return true;
  if (/^\s*(re|fwd?|aw|wg)\s*:/i.test(subject)) return false;
  return BOUNCE_SENDER_NAME.test(name) || BOUNCE_SUBJECT.test(subject);
}

/** IMAP searches that find delivery reports (used by the one-time 7-day re-read and the spam folder read). */
const BOUNCE_SEARCHES: object[] = [{ from: 'mailer-daemon' }, { from: 'postmaster' }, { subject: 'Undeliverable' }, { subject: 'Undelivered' },
  { subject: 'Delivery Status Notification' }, { subject: 'Mail delivery failed' }, { subject: 'Delivery has failed' }, { subject: 'failure notice' },
  { subject: 'Returned mail' }, { subject: 'Delivery Failure' }];

type SearchClient = { list?: () => Promise<{ path: string; specialUse?: string }[]>; getMailboxLock: (p: string) => Promise<{ release(): void }>;
  search?: (q: object, o: object) => Promise<number[] | false>; fetchOne: (u: string, q: object, o: object) => Promise<unknown>;
  fetch: (r: never, q: object, o: object) => AsyncIterable<{ uid: number; envelope?: { from?: { address?: string; name?: string }[]; subject?: string } }> };

async function junkBounces(c: unknown, ctx: Parameters<AgentHandler>[0]): Promise<number> {
  const client = c as SearchClient;
  if (typeof client.list !== 'function' || typeof client.search !== 'function') return 0;
  const box = (await client.list()).find((b) => b.specialUse === '\\Junk' || /(^|[./])(spam|junk)$/i.test(b.path));
  if (!box) return 0;
  const lock = await client.getMailboxLock(box.path);
  let n = 0;
  try {
    const since = new Date(ctx.now.getTime() - 3 * 86400_000); const uids: number[] = [];
    for (const q of BOUNCE_SEARCHES) for (const u of (await client.search({ since, ...q }, { uid: true }).catch(() => false as const)) || []) if (!uids.includes(u) && uids.length < 100) uids.push(u);
    for (const u of uids) {
      const msg = await client.fetchOne(String(u), { source: true }, { uid: true }).catch(() => null) as { source?: Buffer } | null;
      if (msg?.source && await recordBounceReport(ctx.db, msg.source.toString('utf8'))) n++;
    }
  } finally { lock.release(); }
  return n;
}

export const approvalMonitor: AgentHandler = async (ctx) => {
  // Interop differs by host (CJS named export missing on Hostinger, 15 Dec): accept every shape.
  const ImapFlow = await loadImapFlow();
  const st = await ctx.getState<{ lastUid?: number; bounceRescan?: boolean; bounceRescan2?: boolean }>();
  const client = new ImapFlow({ host: ctx.env.IMAP_HOST ?? 'imap.hostinger.com', port: Number(ctx.env.IMAP_PORT ?? 993), secure: true,
    auth: { user: ctx.env.IMAP_USER ?? ctx.env.SMTP_USER!, pass: ctx.env.IMAP_PASSWORD ?? ctx.env.SMTP_PASSWORD! }, logger: false, socketTimeout: 30_000 });
  let seen = 0, flagged = 0, outreachReplies = 0, autoReplies = 0, creatorApplications = 0, bounces = 0, lastUid = st.lastUid ?? 0; const bounceUids: number[] = [];
  const replyUids: { uid: number; addr: string }[] = [];
  // Owner 22 Dec: new RFQs and find-it requests alert the owner within minutes, even if the mailbox cannot be read.
  const requestAlerts = await alertNewRequests(ctx).catch(async (e) => { await ctx.log('warn', 'request alerts failed', { error: (e as Error).message }); return { sent: 0 }; });
  await client.connect();
  try {
    const lock = await client.getMailboxLock('INBOX');
    try {
      const since = new Date(ctx.now.getTime() - 14 * 86400_000); // 14 days: A18 never ran successfully before 22 Dec, so pick up 18-21 Dec replies
      const range = lastUid ? `${lastUid + 1}:*` : { since };
      for await (const m of client.fetch(range as never, { envelope: true, uid: true }, { uid: !!lastUid })) {
        if (m.uid <= lastUid && lastUid) continue;
        seen++; lastUid = Math.max(lastUid, m.uid);
        const from = m.envelope?.from?.[0]; const addr = `${from?.address ?? ''}`; const subject = String(m.envelope?.subject ?? '').slice(0, 200);
        // 22 Dec: delivery-failure reports are read after this loop (imapflow can't run a second command inside a fetch).
        // 24 Dec: a report is also known by its sender's name or its subject, not only a mailer-daemon/postmaster address.
        if (isBounceNotice(addr, String(from?.name ?? ''), subject)) { if (bounceUids.length < 100) bounceUids.push(m.uid); continue; }
        // Supplier outreach replies (A37): log them, mark the prospect replied, stop follow-ups.
        // 23 Dec: out-of-office notes and helpdesk ticket receipts are not replies. They are not logged as replies, so the
        // prospect stays "contacted" (follow-ups continue) and reply counts in Admin and the reports stay real.
        if (addr.includes('@') && (isAutoReply(subject) || isReportSender(addr))) { autoReplies++; continue; }
        // 24 Dec (owner's creator open call for the 1 January videos): applications arrive with the subject "1 January Reel".
        // They are listed for the owner (A60 email) and are never logged as a buyer or supplier reply.
        if (addr.includes('@') && isCreatorApplication(subject)) { await recordCreatorApplication(ctx.db, addr, subject, m.envelope?.date ?? ctx.now); creatorApplications++; continue; }
        if (addr.includes('@') && (await recordOutreachReply(ctx.db, addr, subject) || await recordBuyerReply(ctx.db, addr, subject))) { outreachReplies++; replyUids.push({ uid: m.uid, addr: addr.toLowerCase() }); continue; }
        const net = NETWORKS.find(([re]) => re.test(addr) || re.test(from?.name ?? ''))?.[1];
        if (!net) continue;
        const sig = SIGNAL.find(([re]) => re.test(subject))?.[1];
        if (!sig) continue;
        flagged++;
        await ctx.ownerAction({ kind: sig === 'needs action' ? 'credentials' : 'other', service: 'affiliate', urgency: sig === 'needs action' ? 'urgent' : 'normal',
          title: `${net} email (${sig}): ${subject}`.slice(0, 200), reason: `From ${addr} on ${m.envelope?.date ? new Date(m.envelope.date).toISOString().slice(0, 10) : '?'}. Read only the sender and subject; nothing was changed automatically.`,
          recommendedResponse: sig === 'approved?' ? `If ${net} approved us, set the programme to approved in Admin → Programmes (or run its self-test).` : sig === 'declined?' ? `If ${net} declined, set the programme to rejected in Admin → Programmes.` : `Open the email in the info@ mailbox and complete what ${net} asks.`,
          dedupeKey: `a18:${m.envelope?.messageId ?? `${addr}:${subject}`}`.slice(0, 250) });
      }
      // Bounces (divisions thread, 22 Dec): a permanent failure for one of our outreach addresses suppresses it.
      // 23 Dec, once: re-read the last 7 days of delivery reports, since some ("Unknown To address", "access denied") were
      // not recognised before. Suppression is idempotent, so a report read twice changes nothing.
      // 24 Dec, once more (bounceRescan2): the wider reading below missed some reports before, so the last 7 days are read again.
      if (!st.bounceRescan2 && typeof (client as { search?: unknown }).search === 'function') {
        const since = new Date(ctx.now.getTime() - 7 * 86400_000);
        for (const q of BOUNCE_SEARCHES) {
          const uids = await (client as unknown as { search: (q: object, o: object) => Promise<number[] | false> }).search({ since, ...q }, { uid: true }).catch(() => false as const);
          for (const u of uids || []) if (!bounceUids.includes(u) && bounceUids.length < 300) bounceUids.push(u);
        }
      }
      for (const uid of bounceUids) {
        const msg = await client.fetchOne(String(uid), { source: true }, { uid: true }).catch(() => null) as { source?: Buffer } | null;
        if (msg?.source && await recordBounceReport(ctx.db, msg.source.toString('utf8'))) bounces++;
      }
      // The full text of each reply (read after the listing: IMAP cannot fetch inside a running fetch), for the owner's alert.
      for (const r of replyUids.slice(-50)) {
        let msg: { source?: Buffer } | null | false = null;
        try { msg = await client.fetchOne(String(r.uid), { source: true }, { uid: true }) as { source?: Buffer } | false; } catch { msg = null; }
        const raw = msg && msg.source ? msg.source.toString('utf8') : '';
        const body = raw ? extractPlainText(raw).slice(0, 20_000) : '';
        // 24 Dec (report item 16 counted replies by subject only): an auto-responder whose subject looks normal is caught here by
        // its headers or the start of its text, and taken back out of the reply counts; the prospect goes back to "contacted".
        if (raw && (hasAutoReplyHeaders(raw) || isAutoReply('', stripQuoted(body)))) {
          const gone = (await ctx.db.query(`DELETE FROM outreach_log WHERE id = (SELECT id FROM outreach_log WHERE direction='in' AND to_email=$1 AND body IS NULL ORDER BY created_at DESC LIMIT 1)
              RETURNING prospect_id, buyer_prospect_id`, [r.addr])).rows[0];
          if (gone?.prospect_id) await ctx.db.query(`UPDATE partner_prospects SET status='contacted', updated_at=now() WHERE id=$1 AND status='replied' AND NOT EXISTS (SELECT 1 FROM outreach_log WHERE prospect_id=$1 AND direction='in')`, [gone.prospect_id]);
          if (gone?.buyer_prospect_id) await ctx.db.query(`UPDATE buyer_prospects SET status='contacted', updated_at=now() WHERE id=$1 AND status='replied' AND NOT EXISTS (SELECT 1 FROM outreach_log WHERE buyer_prospect_id=$1 AND direction='in')`, [gone.buyer_prospect_id]);
          if (gone) { autoReplies++; outreachReplies--; }
          continue;
        }
        if (body) await ctx.db.query(`UPDATE outreach_log SET body=$2 WHERE id = (SELECT id FROM outreach_log WHERE direction='in' AND to_email=$1 AND body IS NULL ORDER BY created_at DESC LIMIT 1)`, [r.addr, body]);
      }
    } finally { lock.release(); }
    // 24 Dec: a delivery report the mail server filed as spam was never read. The spam folder is searched for reports only
    // (last 3 days; reading one twice changes nothing). Nothing else there is read, and nothing is moved.
    bounces += await junkBounces(client, ctx).catch(async (e) => { await ctx.log('warn', 'spam folder bounce read failed', { error: (e as Error).message }); return 0; });
  } finally { await client.logout().catch(() => {}); }
  await ctx.setState({ lastUid, at: ctx.now.toISOString(), bounceRescan: true, bounceRescan2: true });
  const autoPurged = await purgeAutoReplies(ctx.db).catch(async (e) => { await ctx.log('warn', 'auto reply purge failed', { error: (e as Error).message }); return 0; });
  const replyAlerts = await alertNewReplies(ctx).catch(async (e) => { await ctx.log('warn', 'reply alerts failed', { error: (e as Error).message }); return { sent: 0, skippedAuto: 0 }; });
  // 22 Dec (demand first): a genuine buyer reply that names a product gets a supplier search straight away (max 10 a day).
  const replySearch = await queueReplySearches(ctx).then(async (q) => ({ ...q, ...(await runReplySearches(ctx)) }))
    .catch(async (e) => { await ctx.log('warn', 'reply supplier search failed', { error: (e as Error).message }); return null; });
  return { emailsChecked: seen, partnerEmailsFlagged: flagged, outreachReplies, autoRepliesIgnored: autoReplies, autoRepliesRemovedFromCounts: autoPurged, creatorApplications, bounces, ownerAlerts: { replies: replyAlerts.sent, autoRepliesSkipped: replyAlerts.skippedAuto, requests: requestAlerts.sent }, ...(replySearch ? { replySupplierSearch: replySearch } : {}) };
};
