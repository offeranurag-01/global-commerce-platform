/**
 * Tender alerts (owner 31 Dec 2026, attraction mission). Plain rules, no AI. Only to verified suppliers that ticked the box in
 * their portal: at most one email a day, only notices added since the last one that share a word with what the supplier sells.
 * The buyer and the official link open in BuySense after signing in.
 */
import type { AgentContext } from '../context.js';
import { publicTenders, sendMail, smtpConfig } from '@gacp/db';
import { countryName, requirementFit, sellingWords } from '@gacp/core';

export async function tenderAlerts(ctx: AgentContext): Promise<{ suppliers: number; emailed: number }> {
  if (!smtpConfig(ctx.env)) return { suppliers: 0, emailed: 0 };
  const sups = (await ctx.db.query(`SELECT s.id, s.company, s.categories, s.last_tender_alert_at since, u.email,
      coalesce((SELECT array_agg(c.title) FROM (SELECT title FROM supplier_catalog_items WHERE supplier_id=s.id ORDER BY updated_at DESC LIMIT 300) c), '{}') items
    FROM supplier_accounts s JOIN users u ON u.id=s.user_id WHERE s.status='verified' AND s.tender_alerts AND s.last_tender_alert_at < now() - interval '20 hours'`)).rows;
  if (!sups.length) return { suppliers: 0, emailed: 0 };
  const soon = ctx.now.getTime() + 3 * 86_400_000;
  const open = (await publicTenders(ctx.db)).filter((t) => new Date(t.closesAt).getTime() > soon);
  const site = (ctx.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, ''); let emailed = 0;
  for (const s of sups) {
    const sells = sellingWords([...s.categories, ...s.items]);
    const fit = open.filter((t) => new Date(t.createdAt) > new Date(s.since)).map((t) => ({ t, n: requirementFit(sells, t.title, t.trade).length })).filter((x) => x.n)
      .sort((a, b) => b.n - a.n).map((x) => x.t);
    if (!fit.length) continue;
    const list = fit.slice(0, 10).map((t, i) => `${i + 1}. ${t.title}${t.country ? `, ${countryName(t.country)}` : ''}, closes ${t.closesAt.slice(0, 10)}\n${site}/requirements/${t.id}?utm_source=alert&utm_medium=email&utm_campaign=tender-alerts`).join('\n\n');
    const sent = await sendMail(ctx.db, ctx.env, { kind: 'supplier_notice', to: s.email, relatedId: s.id, subject: `${fit.length} new public tender${fit.length === 1 ? '' : 's'} that may fit ${s.company}`,
      text: `Hello ${s.company} team,\n\nThese public tenders share a word with what you sell:\n\n${list}${fit.length > 10 ? `\n\nSee all ${fit.length} in your portal: ${site}/supplier` : ''}\n\nSign in to see the buyer and the official notice. You bid with the public buyer directly, under its own rules. This is information, not a promise of an order.\n\nYou asked for these emails, at most one a day. Switch them off in your portal: ${site}/supplier\n\nTeam BuySense` });
    if (sent.status === 'sent') { emailed++; await ctx.db.query(`UPDATE supplier_accounts SET last_tender_alert_at=now() WHERE id=$1`, [s.id]); }
  }
  return { suppliers: sups.length, emailed };
}
