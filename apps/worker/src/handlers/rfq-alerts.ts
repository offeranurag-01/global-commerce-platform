/**
 * RFQ alerts for verified suppliers (owner item 4, 17 Dec 2026). Deterministic: no AI.
 * At most one digest email a day per supplier, listing new confirmed business RFQs (last 7 days, still open) that match the
 * supplier's categories or catalogue and that it ships to. Buyer email, company and budget are never included: suppliers quote
 * through the portal. Suppliers switch alerts off in the portal.
 */
import type { AgentContext } from '../context.js';
import { sendMail, smtpConfig } from '@gacp/db';
import { rfqFeePerRequest, termsAccepted, notTestRequestSql, requestLine, hideContacts } from '@gacp/core';

/** Words that say nothing about the product: "for" alone matched "boxes for ..." to "training for teachers" (31 Dec). */
const SMALL = new Set(['for', 'and', 'the', 'with', 'from', 'per', 'our', 'your', 'need', 'needs']);
const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !SMALL.has(w));

/** Does this RFQ fit the supplier? Ships there (or no country/limits given), and shares a word with its categories or catalogue. */
export function rfqMatches(rfq: { terms: string; request_text: string; country_code: string | null },
  s: { ships_to: string[]; categories: string[]; catalogue: string[] }): boolean {
  if (rfq.country_code && s.ships_to.length && !s.ships_to.includes(rfq.country_code)) return false;
  const vocab = new Set([...s.categories, ...s.catalogue].flatMap(words));
  if (!vocab.size) return true; // nothing declared yet: show every RFQ they can ship to
  const want = new Set([...words(rfq.terms), ...words(rfq.request_text)]);
  for (const w of want) if (vocab.has(w) || vocab.has(w.replace(/s$/, '')) || vocab.has(`${w}s`)) return true;
  return false;
}

export async function rfqSupplierAlerts(ctx: AgentContext): Promise<{ suppliers: number; emailed: number; rfqs: number; skipped?: string }> {
  if (!smtpConfig(ctx.env)) return { suppliers: 0, emailed: 0, rfqs: 0, skipped: 'email not configured' };
  const rfqs = (await ctx.db.query(`SELECT id, supplier_id, terms, request_text, company, country_code, quantity, needed_by, confirmed_at, rfq_fee_rate FROM shopping_requests
      WHERE kind='business' AND active AND confirmed_at IS NOT NULL AND confirmed_at > now() - interval '7 days' AND expires_at > now() AND ${notTestRequestSql()}
      ORDER BY confirmed_at DESC LIMIT 200`)).rows;
  if (!rfqs.length) return { suppliers: 0, emailed: 0, rfqs: 0 };
  // Owner 18 Dec 2026: BuySense states its fee on each RFQ. Suppliers on terms 2026-12-18+ can quote only once it is set, so ask the owner.
  for (const r of rfqs.filter((x) => x.rfq_fee_rate == null))
    await ctx.ownerAction({ kind: 'other', urgency: 'urgent', service: 'rfq', title: `Set the BuySense fee for RFQ: ${String(r.request_text).slice(0, 70)}`,
      reason: `Suppliers on the current terms can quote on this request only after you state BuySense's fee (0.5% to 10% of order value, excluding tax and shipping). It cannot be raised after a supplier quotes.`,
      recommendedResponse: 'Admin → Procurement → Open RFQs: enter the fee for this request.', dedupeKey: `rfq-fee:${r.id}` });
  const sups = (await ctx.db.query(`SELECT s.id, s.company, s.ships_to, s.categories, s.last_rfq_alert_at, s.decided_at, u.email, s.terms_version, s.terms_accepted_at,
        coalesce((SELECT array_agg(c.title || ' ' || coalesce(c.category,'')) FROM (SELECT title, category FROM supplier_catalog_items WHERE supplier_id=s.id ORDER BY updated_at DESC LIMIT 300) c), '{}') catalogue
      FROM supplier_accounts s JOIN users u ON u.id=s.user_id
     WHERE s.status='verified' AND s.rfq_alerts AND (s.last_rfq_alert_at IS NULL OR s.last_rfq_alert_at < now() - interval '20 hours')`)).rows;
  const site = ctx.env.SITE_URL ?? 'https://buysense.online'; const brand = ctx.env.BRAND_NAME ?? 'BuySense';
  let emailed = 0;
  for (const s of sups) {
    const since = new Date(Math.max(new Date(s.last_rfq_alert_at ?? 0).getTime(), new Date(s.decided_at ?? 0).getTime() - 7 * 86_400_000));
    const quoted = new Set((await ctx.db.query(`SELECT request_id FROM rfq_quotes WHERE supplier_id=$1`, [s.id])).rows.map((r) => r.request_id));
    const needsFee = termsAccepted(s) && rfqFeePerRequest(s, ctx.now); // not yet accepted: they still hear of requests (the portal shows when the fee is set)
    const fit = rfqs.filter((r) => new Date(r.confirmed_at) > since && !quoted.has(r.id) && !(needsFee && r.rfq_fee_rate == null)
      && (r.supplier_id === s.id || rfqMatches(r, { ships_to: s.ships_to ?? [], categories: s.categories ?? [], catalogue: s.catalogue ?? [] })))
      // A buyer who asked on this company's own page comes first (26 Dec).
      .sort((a, b) => Number(b.supplier_id === s.id) - Number(a.supplier_id === s.id)).slice(0, 10);
    if (!fit.length) continue;
    const list = fit.map((r, i) => `${i + 1}. ${r.supplier_id === s.id ? '[Asked on your BuySense page] ' : ''}${requestLine(hideContacts(String(r.request_text), r.company), r.quantity)}${r.country_code ? `, deliver to ${r.country_code}` : ''}${r.needed_by ? `, needed by ${new Date(r.needed_by).toISOString().slice(0, 10)}` : ''}${needsFee && r.rfq_fee_rate != null ? `, BuySense fee ${+(Number(r.rfq_fee_rate) * 100).toFixed(2)}% on a completed order` : ''}`).join('\n');
    const sent = await sendMail(ctx.db, ctx.env, { kind: 'supplier_notice', to: s.email, relatedId: s.id,
      subject: `${fit.length} new request${fit.length === 1 ? '' : 's'} for quotation on ${brand}`,
      text: `Hello ${s.company} team,\n\nNew business requests for quotation that match what you sell:\n\n${list}\n\nSee the details and send a quote: ${site}/supplier\n\nBuyers see quotes side by side by total cost. Quoting is free. A quote is not an order: if a buyer wants to go ahead, we contact you first.\n\nYou get at most one of these emails a day. Switch them off in your supplier portal: ${site}/supplier\n\n${brand}` });
    if (sent.status === 'sent') { emailed++; await ctx.db.query(`UPDATE supplier_accounts SET last_rfq_alert_at=now() WHERE id=$1`, [s.id]); }
  }
  return { suppliers: sups.length, emailed, rfqs: rfqs.length };
}
