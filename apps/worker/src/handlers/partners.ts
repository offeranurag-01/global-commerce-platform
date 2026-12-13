import { buildAffiliateLink, validateTrackedUrl, trackedLinkHosts } from '@gacp/core';
import type { AgentHandler } from '../context.js';

/** Publisher ids live in env vars named AFF_*; any other name is refused so a template can never read other secrets. */
export const PUBLISHER_ENV = /^AFF_[A-Z0-9_]{2,60}$/;
const LIVE_PROGRAMME = ['approved', 'integrated'];
const BATCH = 2000;

// ─── A19 Affiliate Link Management (S6.8) ───
export const affiliateLinks: AgentHandler = async (ctx) => {
  const state = await ctx.getState<{ cursor?: string; suspendedIds?: string[] }>();
  const out = { checked: 0, built: 0, disabled: 0, suspended: 0, restored: 0, buildFailures: 0, templateRequests: 0, passComplete: false };

  // Offers this agent suspended earlier come back for re-validation once their programme is live again.
  const prev = state.suspendedIds ?? [];
  const stillSuspended = new Set(prev);
  if (prev.length) {
    const back = await ctx.db.query(`UPDATE offers o SET status='pending' FROM affiliate_programmes ap
       WHERE o.id = ANY($1) AND o.status='suspended' AND ap.id=o.programme_id AND ap.status = ANY($2) RETURNING o.id`, [prev, LIVE_PROGRAMME]);
    out.restored = back.rowCount ?? 0;
    for (const r of back.rows) stillSuspended.delete(r.id);
  }

  const rows = (await ctx.db.query(`
    SELECT o.id, o.status, o.destination_url, o.tracked_url, o.programme_id, ap.name programme, ap.status programme_status,
           t.template, t.append_params, t.allowed_hosts, t.publisher_id_ref
      FROM offers o
      LEFT JOIN affiliate_programmes ap ON ap.id=o.programme_id
      LEFT JOIN LATERAL (SELECT template, append_params, allowed_hosts, publisher_id_ref FROM affiliate_link_templates lt
                          WHERE lt.programme_id=o.programme_id AND (lt.country_code=o.country_code OR lt.country_code IS NULL)
                          ORDER BY lt.country_code NULLS LAST LIMIT 1) t ON true
     WHERE o.model IN ('affiliate','software_affiliate','lead_gen') AND o.status IN ('pending','active','stale','suspended')
       AND ($1::uuid IS NULL OR o.id > $1) ORDER BY o.id LIMIT $2`, [state.cursor ?? null, BATCH])).rows;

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
    if (!o.tracked_url) {
      if (!o.template) { if (o.programme_id) needTemplate.set(o.programme_id, o.programme); continue; }
      if (!o.destination_url) continue;
      const ref: string | null = o.publisher_id_ref;
      if (ref && !PUBLISHER_ENV.test(ref)) { out.buildFailures++; await ctx.log('warn', 'publisher id reference refused (must be AFF_*)', { programme: o.programme }); continue; }
      const publisherId = ref ? ctx.env[ref] : undefined;
      if (/\{publisherId\}/.test(o.template) && !publisherId) { out.buildFailures++; await ctx.log('warn', 'tracked link not built: publisher id env var not set', { programme: o.programme, env: ref }); continue; }
      try {
        const url = buildAffiliateLink(o.destination_url, { template: o.template, appendParams: o.append_params ?? {}, allowedHosts: merchantHosts, publisherId });
        const v = validateTrackedUrl(url, trackedLinkHosts(o.template, merchantHosts));
        if (!v.ok) throw new Error(v.reason);
        await ctx.db.query(`UPDATE offers SET tracked_url=$2 WHERE id=$1`, [o.id, v.url]); out.built++;
      } catch (e) { out.buildFailures++; await ctx.log('warn', 'tracked link not built', { offer: o.id, programme: o.programme, reason: (e as Error).message }); }
      continue;
    }
    const v = validateTrackedUrl(o.tracked_url, o.template ? trackedLinkHosts(o.template, merchantHosts) : null);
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
  await ctx.setState({ cursor: out.passComplete ? null : rows.at(-1)?.id ?? null, suspendedIds: [...stillSuspended].slice(-5000) });
  return out;
};

// ─── A47 Commission Tracking (S23) ───
export const commissionTracking: AgentHandler = async (ctx) => {
  const month = ctx.now.toISOString().slice(0, 7);
  const programmes = (await ctx.db.query(`SELECT id, name, coalesce(attribution_window_days, 30) win, checks->>'last_report_import_at' last_import,
      (SELECT count(*) FROM affiliate_clicks k JOIN offers o ON o.id=k.offer_id WHERE o.programme_id=ap.id AND k.clicked_at > now() - interval '35 days')::int clicks35
     FROM affiliate_programmes ap WHERE status = ANY($1) ORDER BY name`, [LIVE_PROGRAMME])).rows;
  const totals = (await ctx.db.query(`SELECT ap.name programme, c.currency_code currency, c.status, count(*)::int n, sum(c.amount)::float amount
      FROM commissions c JOIN affiliate_programmes ap ON ap.id=c.programme_id GROUP BY 1,2,3 ORDER BY 1,2,3`)).rows;
  const out: Record<string, unknown> = { liveProgrammes: programmes.length, totals, stuckPending: [] as unknown[], highReversal: [] as unknown[], reportsOverdue: [] as string[] };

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
