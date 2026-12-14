import { buildAffiliateLink, validateTrackedUrl, trackedLinkHosts } from '@gacp/core';
import { cuelinksConfig, cuelinksConvert, cuelinksTransactionsSince, cuelinksToCommissions, ensureCuelinksProgramme, importCommissions, CUELINKS_LINK_HOSTS,
  awinConfig, awinJoinedProgrammes, syncAwinProgrammes, awinFeedList, syncAwinFeeds, syncAwinCommissionRates, awinRecentTransactions, awinToCommissions,
  admitadConfig, admitadToken, admitadWebsite, admitadConnectedProgrammes, syncAdmitadProgrammes, admitadActions, admitadToCommissions } from '@gacp/db';
import type { AgentHandler } from '../context.js';

/** Publisher ids live in env vars named AFF_*; any other name is refused so a template can never read other secrets. */
export const PUBLISHER_ENV = /^AFF_[A-Z0-9_]{2,60}$/;
/** 'provisional' = the programme's terms allow promoting while it reviews the site (set by an admin). */
const LIVE_PROGRAMME = ['approved', 'integrated', 'provisional'];
const BATCH = 2000;
/** Cuelinks link conversions per A19 run (one API call each). */
export const CUELINKS_CONVERT_CAP = 200;

// ─── A19 Affiliate Link Management (S6.8) ───
export const affiliateLinks: AgentHandler = async (ctx) => {
  const state = await ctx.getState<{ cursor?: string; suspendedIds?: string[] }>();
  const out: Record<string, any> & { checked: number; built: number; cuelinksConverted: number; cuelinksNotAffiliated: number; cuelinksErrors: number; disabled: number; suspended: number; restored: number; buildFailures: number; templateRequests: number; passComplete: boolean } = { checked: 0, built: 0, cuelinksConverted: 0, cuelinksNotAffiliated: 0, cuelinksErrors: 0, disabled: 0, suspended: 0, restored: 0, buildFailures: 0, templateRequests: 0, passComplete: false };

  // Offers this agent suspended earlier come back for re-validation once their programme is live again.
  const prev = state.suspendedIds ?? [];
  const stillSuspended = new Set(prev);
  if (prev.length) {
    const back = await ctx.db.query(`UPDATE offers o SET status='pending' FROM affiliate_programmes ap
       WHERE o.id = ANY($1) AND o.status='suspended' AND ap.id=o.programme_id AND ap.status = ANY($2) RETURNING o.id`, [prev, LIVE_PROGRAMME]);
    out.restored = back.rowCount ?? 0;
    for (const r of back.rows) stillSuspended.delete(r.id);
  }

  const awin = await syncAwin(ctx);
  const admitad = await syncAdmitad(ctx);

  const rows = (await ctx.db.query(`
    SELECT o.id, o.status, o.destination_url, o.tracked_url, o.programme_id, ap.name programme, ap.status programme_status, ap.checks->>'integration' integration,
           t.template, t.append_params, t.allowed_hosts, t.publisher_id_ref
      FROM offers o
      LEFT JOIN affiliate_programmes ap ON ap.id=o.programme_id
      LEFT JOIN LATERAL (SELECT template, append_params, allowed_hosts, publisher_id_ref FROM affiliate_link_templates lt
                          WHERE lt.programme_id=o.programme_id AND (lt.country_code=o.country_code OR lt.country_code IS NULL)
                          ORDER BY lt.country_code NULLS LAST LIMIT 1) t ON true
     WHERE o.model IN ('affiliate','software_affiliate','lead_gen') AND o.status IN ('pending','active','stale','suspended')
       AND ($1::uuid IS NULL OR o.id > $1) ORDER BY o.id LIMIT $2`, [state.cursor ?? null, BATCH])).rows;

  const cue = cuelinksConfig(ctx.env);
  const needTemplate = new Map<string, string>();
  for (const o of rows) {
    out.checked++;
    if (o.programme_id && !LIVE_PROGRAMME.includes(o.programme_status)) {
      if (o.status === 'active' || o.status === 'pending') {
        await ctx.db.query(`UPDATE offers SET status='suspended' WHERE id=$1`, [o.id]);
        stillSuspended.add(o.id); out.suspended++;
        await ctx.log('info', 'offer suspended: programme not approved', { offer: o.id, programme: o.programme, status: o.programme_status });
      }
      continue;
    }
    if (o.status === 'suspended') { stillSuspended.delete(o.id); continue; }
    const merchantHosts: string[] = o.allowed_hosts ?? [];
    const isCue = o.integration === 'cuelinks';
    // Cuelinks: ask the API, which also says whether the merchant actually pays on this channel.
    if (!o.tracked_url && isCue && cue && o.destination_url) {
      if (out.cuelinksConverted + out.cuelinksNotAffiliated + out.cuelinksErrors >= CUELINKS_CONVERT_CAP) continue;
      try {
        const r = await cuelinksConvert(cue, o.destination_url, `offer-${o.id}`.slice(0, 50));
        if (!r.affiliated) { out.cuelinksNotAffiliated++; await ctx.log('info', 'cuelinks: merchant not affiliated, no link built', { offer: o.id }); continue; }
        const v = validateTrackedUrl(r.tracking_url, [...CUELINKS_LINK_HOSTS, ...merchantHosts]);
        if (!v.ok) throw new Error(v.reason);
        await ctx.db.query(`UPDATE offers SET tracked_url=$2 WHERE id=$1`, [o.id, v.url]); out.cuelinksConverted++;
      } catch (e) { out.cuelinksErrors++; await ctx.log('warn', 'cuelinks link conversion failed', { offer: o.id, reason: (e as Error).message }); }
      continue;
    }
    if (!o.tracked_url) {
      if (!o.template) { if (o.programme_id) needTemplate.set(o.programme_id, o.programme); continue; }
      if (!o.destination_url) continue;
      const ref: string | null = o.publisher_id_ref;
      if (ref && !PUBLISHER_ENV.test(ref)) { out.buildFailures++; await ctx.log('warn', 'publisher id reference refused (must be AFF_*)', { programme: o.programme }); continue; }
      const publisherId = ref ? ctx.env[ref] : undefined;
      if (/\{publisherId\}/.test(o.template + JSON.stringify(o.append_params ?? {})) && !publisherId) { out.buildFailures++; await ctx.log('warn', 'tracked link not built: publisher id env var not set', { programme: o.programme, env: ref }); continue; }
      try {
        const url = buildAffiliateLink(o.destination_url, { template: o.template, appendParams: o.append_params ?? {}, allowedHosts: merchantHosts, publisherId });
        const v = validateTrackedUrl(url, trackedLinkHosts(o.template, merchantHosts));
        if (!v.ok) throw new Error(v.reason);
        await ctx.db.query(`UPDATE offers SET tracked_url=$2 WHERE id=$1`, [o.id, v.url]); out.built++;
      } catch (e) { out.buildFailures++; await ctx.log('warn', 'tracked link not built', { offer: o.id, programme: o.programme, reason: (e as Error).message }); }
      continue;
    }
    const v = validateTrackedUrl(o.tracked_url, isCue ? [...CUELINKS_LINK_HOSTS, ...merchantHosts] : o.template ? trackedLinkHosts(o.template, merchantHosts) : null);
    if (!v.ok) {
      await ctx.db.query(`UPDATE offers SET status='disabled', tracked_url=NULL WHERE id=$1`, [o.id]);
      out.disabled++;
      await ctx.log('warn', 'invalid tracked link removed; offer disabled', { offer: o.id, programme: o.programme, reason: v.reason });
    }
  }

  for (const [pid, name] of needTemplate) {
    if (await ctx.ownerAction({
      kind: 'credentials', title: `Add a link template for ${name}`, service: name, dedupeKey: `a19-template-${pid}`,
      reason: `Offers from ${name} have no tracked link and the feed does not supply one, so they cannot be shown.`,
      informationNeeded: 'The deep-link format from the network dashboard (with {url} where the product URL goes) and the hosts it uses. Put your publisher id in a Hostinger env var named AFF_<NAME>.',
      commercialConsequence: 'These products earn nothing until links exist.', recommendedResponse: 'Admin → Programmes → add link template.',
    })) out.templateRequests++;
  }

  out.passComplete = rows.length < BATCH;
  if (awin) out.awin = awin;
  if (admitad) out.admitad = admitad;
  await ctx.setState({ cursor: out.passComplete ? null : rows.at(-1)?.id ?? null, suspendedIds: [...stillSuspended].slice(-5000) });
  return out;
};

// ─── A47 Commission Tracking (S23) ───
export const commissionTracking: AgentHandler = async (ctx) => {
  const month = ctx.now.toISOString().slice(0, 7);
  const cuelinks = await syncCuelinks(ctx);
  const awin = await syncAwinCommissions(ctx);
  const admitad = await syncAdmitadCommissions(ctx);
  const programmes = (await ctx.db.query(`SELECT id, name, coalesce(attribution_window_days, 30) win, checks->>'last_report_import_at' last_import,
      (SELECT count(*) FROM affiliate_clicks k JOIN offers o ON o.id=k.offer_id WHERE o.programme_id=ap.id AND k.clicked_at > now() - interval '35 days')::int clicks35
     FROM affiliate_programmes ap WHERE status = ANY($1) ORDER BY name`, [LIVE_PROGRAMME])).rows;
  const totals = (await ctx.db.query(`SELECT ap.name programme, c.currency_code currency, c.status, count(*)::int n, sum(c.amount)::float amount
      FROM commissions c JOIN affiliate_programmes ap ON ap.id=c.programme_id GROUP BY 1,2,3 ORDER BY 1,2,3`)).rows;
  const out: Record<string, unknown> = { cuelinks, awin, admitad, liveProgrammes: programmes.length, totals, stuckPending: [] as unknown[], highReversal: [] as unknown[], reportsOverdue: [] as string[] };

  for (const p of programmes) {
    const stuck = (await ctx.db.query(`SELECT count(*)::int n, coalesce(sum(amount),0)::float amount FROM commissions
       WHERE programme_id=$1 AND status='pending' AND event_at < now() - make_interval(days => $2 + 90)`, [p.id, p.win])).rows[0];
    if (stuck.n > 0) {
      (out.stuckPending as unknown[]).push({ programme: p.name, ...stuck });
      await ctx.ownerAction({ kind: 'other', title: `${stuck.n} commissions from ${p.name} still pending`, service: p.name, dedupeKey: `a47-stuck-${p.id}-${month}`,
        reason: `They are older than the attribution window plus 90 days and have not been approved or declined.`,
        recommendedResponse: 'Raise a query with the network (most have a "missing/late commission" form).' });
    }
    const rev = (await ctx.db.query(`SELECT count(*)::int n, count(*) FILTER (WHERE status='reversed')::int r FROM commissions
       WHERE programme_id=$1 AND event_at > now() - interval '90 days' AND status <> 'pending'`, [p.id])).rows[0];
    if (rev.n >= 10 && rev.r / rev.n > 0.3) {
      (out.highReversal as unknown[]).push({ programme: p.name, decided: rev.n, reversed: rev.r });
      await ctx.log('warn', 'high reversal rate', { programme: p.name, decided: rev.n, reversed: rev.r });
    }
    const stale = !p.last_import || ctx.now.getTime() - new Date(p.last_import).getTime() > 35 * 86_400_000;
    if (p.clicks35 > 0 && stale) {
      (out.reportsOverdue as string[]).push(p.name);
      await ctx.ownerAction({ kind: 'other', title: `Upload this month's ${p.name} commission report`, service: p.name, dedupeKey: `a47-report-${p.id}-${month}`,
        reason: `${p.clicks35} clicks went to ${p.name} in the last 35 days but no commission report has been imported since ${p.last_import ? String(p.last_import).slice(0, 10) : 'the start'}.`,
        recommendedResponse: 'Export transactions (CSV) from the network dashboard and import it in Admin → Programmes.' });
    }
  }
  out.unmatchedSubIds90d = Number((await ctx.db.query(`SELECT count(*) n FROM commissions c WHERE c.event_at > now() - interval '90 days' AND c.sub_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM affiliate_clicks k WHERE k.sub_id=c.sub_id)`)).rows[0].n);
  await ctx.setState(out);
  return out;
};

/** Pulls Cuelinks transactions changed since the last sync into the commissions ledger (only once the API is verified). */
async function syncCuelinks(ctx: Parameters<AgentHandler>[0]): Promise<Record<string, unknown> | null> {
  const cue = cuelinksConfig(ctx.env);
  if (!cue) return null;
  const p = await ensureCuelinksProgramme(ctx.db);
  if (!LIVE_PROGRAMME.includes(p.status)) return { skipped: `programme is ${p.status}; Admin → Settings → Test Cuelinks marks it integrated` };
  const state = await ctx.getState<{ cuelinksSince?: string }>();
  const since = state.cuelinksSince ?? new Date(ctx.now.getTime() - 90 * 86400_000).toISOString();
  const startedAt = ctx.now.toISOString();
  try {
    const txns = await cuelinksTransactionsSince(cue, since);
    const { rows, skipped } = cuelinksToCommissions(txns, cue.channelId);
    const stats = await importCommissions(ctx.db, p.id, rows);
    await ctx.db.query(`UPDATE affiliate_programmes SET checks = checks || jsonb_build_object('last_report_import_at', $2::text) WHERE id=$1`, [p.id, startedAt]);
    await ctx.setState({ ...state, cuelinksSince: startedAt });
    return { since, fetched: txns.length, skipped, ...stats };
  } catch (e) {
    await ctx.log('warn', 'cuelinks transaction sync failed', { reason: (e as Error).message });
    return { since, error: (e as Error).message };
  }
}

/** A19: joined Awin advertisers → programmes + cread.php templates; their feeds → product_feeds (needs AWIN_API_TOKEN, AFF_AWIN). */
async function syncAwin(ctx: Parameters<AgentHandler>[0]): Promise<Record<string, unknown> | null> {
  const c = awinConfig(ctx.env);
  if (!c) return null;
  const out: Record<string, unknown> = {};
  try { out.programmes = await syncAwinProgrammes(ctx.db, await awinJoinedProgrammes(c)); }
  catch (e) { out.programmesError = (e as Error).message; await ctx.log('warn', 'awin programme sync failed', { reason: out.programmesError }); return out; }
  try { out.commissionRates = await syncAwinCommissionRates(ctx.db, c); } catch (e) { out.commissionsError = (e as Error).message; }
  if (c.feedKey) {
    try { out.feeds = await syncAwinFeeds(ctx.db, await awinFeedList(c)); }
    catch (e) { out.feedsError = (e as Error).message; await ctx.log('warn', 'awin feed list sync failed', { reason: out.feedsError }); }
  }
  return out;
}

/** A47: Awin transactions (last 31 days by transaction or validation date) into each advertiser's ledger. */
async function syncAwinCommissions(ctx: Parameters<AgentHandler>[0]): Promise<Record<string, unknown> | null> {
  const c = awinConfig(ctx.env);
  if (!c) return null;
  try {
    const txns = await awinRecentTransactions(c, ctx.now);
    const { byAdvertiser, skipped } = awinToCommissions(txns);
    const progs = new Map<string, { id: string; status: string }>((await ctx.db.query(`SELECT id, status, checks->>'awin_mid' mid FROM affiliate_programmes WHERE checks->>'integration'='awin'`)).rows.map((r) => [r.mid, r]));
    const totals = { fetched: txns.length, skipped, inserted: 0, updated: 0, unchanged: 0, refused: 0, unknownAdvertiser: 0 };
    for (const [mid, rows] of byAdvertiser) {
      const p = progs.get(String(mid));
      if (!p) { totals.unknownAdvertiser += rows.length; continue; } // recorded once the advertiser syncs as a programme
      const s = await importCommissions(ctx.db, p.id, rows);
      totals.inserted += s.inserted; totals.updated += s.updated; totals.unchanged += s.unchanged; totals.refused += s.refused;
      await ctx.db.query(`UPDATE affiliate_programmes SET checks = checks || jsonb_build_object('last_report_import_at', $2::text) WHERE id=$1`, [p.id, ctx.now.toISOString()]);
    }
    return totals;
  } catch (e) {
    await ctx.log('warn', 'awin transaction sync failed', { reason: (e as Error).message });
    return { error: (e as Error).message };
  }
}

/** A19: Admitad programmes connected to our ad space → programmes + gotolink templates. */
async function syncAdmitad(ctx: Parameters<AgentHandler>[0]): Promise<Record<string, unknown> | null> {
  const c = admitadConfig(ctx.env);
  if (!c) return null;
  try {
    const token = await admitadToken(c);
    const w = await admitadWebsite(c, token);
    return { adSpace: w.id, ...(await syncAdmitadProgrammes(ctx.db, await admitadConnectedProgrammes(c, token, w.id))) };
  } catch (e) {
    await ctx.log('warn', 'admitad programme sync failed', { reason: (e as Error).message });
    return { error: (e as Error).message };
  }
}

/** A47: Admitad actions whose status changed since the last sync, per programme. */
async function syncAdmitadCommissions(ctx: Parameters<AgentHandler>[0]): Promise<Record<string, unknown> | null> {
  const c = admitadConfig(ctx.env);
  if (!c) return null;
  const state = await ctx.getState<{ admitadSince?: string }>();
  try {
    const token = await admitadToken(c);
    const w = await admitadWebsite(c, token);
    const actions = await admitadActions(c, token, w.id, state.admitadSince ? new Date(state.admitadSince) : null, ctx.now);
    const { byCampaign, skipped } = admitadToCommissions(actions);
    const progs = new Map<string, string>((await ctx.db.query(`SELECT id, checks->>'admitad_id' cid FROM affiliate_programmes WHERE checks->>'integration'='admitad'`)).rows.map((r) => [r.cid, r.id]));
    const totals = { fetched: actions.length, skipped, inserted: 0, updated: 0, unchanged: 0, refused: 0, unknownProgramme: 0 };
    for (const [cid, rows] of byCampaign) {
      const pid = progs.get(String(cid));
      if (!pid) { totals.unknownProgramme += rows.length; continue; }
      const s = await importCommissions(ctx.db, pid, rows);
      totals.inserted += s.inserted; totals.updated += s.updated; totals.unchanged += s.unchanged; totals.refused += s.refused;
      await ctx.db.query(`UPDATE affiliate_programmes SET checks = checks || jsonb_build_object('last_report_import_at', $2::text) WHERE id=$1`, [pid, ctx.now.toISOString()]);
    }
    // Only move the cursor when every action could be filed; otherwise retry the same window next run.
    if (!totals.unknownProgramme) await ctx.setState({ admitadSince: ctx.now.toISOString() });
    return totals;
  } catch (e) {
    await ctx.log('warn', 'admitad statistics sync failed', { reason: (e as Error).message });
    return { error: (e as Error).message };
  }
}
