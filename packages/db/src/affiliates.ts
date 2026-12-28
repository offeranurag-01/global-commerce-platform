import type pg from 'pg';
import { AFFILIATE_CODE, AFFILIATE_FOUNDING_DAYS, AFFILIATE_FOUNDING_KEY, AFFILIATE_FOUNDING_SEATS, AFFILIATE_HOLD_DAYS, AFFILIATE_POWDER_KEY, CURRENCY_MINOR_UNITS, POWDER_JARS, marginCommission, powderCommission, studioCommission, type AffiliateFoundingRates, type AffiliatePowderRates } from '@gacp/core';

/** BuySense's own affiliate programme (owner 24 Dec 2026). Rates and terms: packages/core/src/affiliate-programme.ts. */
export async function activeAffiliate(db: pg.Pool | pg.PoolClient, code: unknown): Promise<{ id: string; email: string; code: string } | null> {
  const c = String(code ?? '').trim().toUpperCase();
  if (!AFFILIATE_CODE.test(c)) return null;
  return (await db.query(`SELECT id, email, code FROM affiliate_accounts WHERE code=$1 AND status='active'`, [c])).rows[0] ?? null;
}

/** The owner's better terms for the first to join; null until set in Admin → Affiliates. */
export async function foundingRates(db: pg.Pool): Promise<AffiliateFoundingRates | null> {
  const v = (await db.query(`SELECT value FROM system_settings WHERE key=$1`, [AFFILIATE_FOUNDING_KEY])).rows[0]?.value;
  return typeof v?.share === 'number' && typeof v?.plants === 'number' ? { share: v.share, plants: v.plants } : null;
}
/** The owner's powder rates, as shares of the price; null until set in Admin → Affiliates. */
export async function powderRates(db: pg.Pool): Promise<AffiliatePowderRates | null> {
  const v = (await db.query(`SELECT value FROM system_settings WHERE key=$1`, [AFFILIATE_POWDER_KEY])).rows[0]?.value;
  return typeof v?.jar === 'number' && typeof v?.bulk === 'number' ? { jar: v.jar, bulk: v.bulk } : null;
}
export interface FoundingState { rates: AffiliateFoundingRates; startedOn: string | null; endsOn: string | null; active: boolean }
/**
 * Whether this affiliate has the better terms on a day (Indian time). Null when they are not among the first to join or no terms are set.
 * Accounts are never deleted, so a place among the first does not move. The first day is the day their first post was seen live.
 */
export async function foundingState(db: pg.Pool, affiliateId: string, at: Date = new Date()): Promise<FoundingState | null> {
  const rates = await foundingRates(db);
  if (!rates) return null;
  const r = (await db.query(`SELECT to_char(d.start,'YYYY-MM-DD') started, to_char(d.start + $2::int - 1,'YYYY-MM-DD') ends,
        coalesce(($3::timestamptz AT TIME ZONE 'Asia/Kolkata')::date BETWEEN d.start AND d.start + $2::int - 1, false) active
      FROM affiliate_accounts a, LATERAL (SELECT (a.first_post_checked_at AT TIME ZONE 'Asia/Kolkata')::date AS start) d
      WHERE a.id=$1 AND (SELECT count(*) FROM affiliate_accounts b WHERE (b.created_at, b.id) < (a.created_at, a.id)) < $4`,
    [affiliateId, AFFILIATE_FOUNDING_DAYS, at, AFFILIATE_FOUNDING_SEATS])).rows[0];
  return r ? { rates, startedOn: r.started, endsOn: r.ends, active: r.active } : null;
}

/**
 * After a verified payment: credit the affiliate with half of our margin on the order (or their better share while it runs). Idempotent (one sale per order).
 * The cost of each line was stored at the moment of sale (order_items.unit_cost); without it the commission stays empty and the
 * owner sets it. Shipping charged on top is not margin, so it is left out.
 */
export async function affiliateOnPaid(db: pg.Pool, orderId: string): Promise<void> {
  const o = (await db.query(`SELECT id, email, affiliate_code, subtotal::float subtotal, discount::float discount, trim(currency_code) currency, paid_at
      FROM orders WHERE id=$1 AND paid_at IS NOT NULL AND affiliate_code IS NOT NULL AND NOT is_synthetic`, [orderId])).rows[0];
  if (!o) return;
  const a = await activeAffiliate(db, o.affiliate_code);
  if (!a || a.email.toLowerCase() === String(o.email).toLowerCase()) return; // no commission on one's own order
  const lines = (await db.query(`SELECT i.quantity::int quantity, i.unit_cost::float unit_cost, p.title FROM order_items i
      JOIN offers f ON f.id=i.offer_id JOIN products p ON p.id=f.product_id WHERE i.order_id=$1`, [orderId])).rows;
  const cost = lines.length && lines.every((l) => l.unit_cost != null) ? lines.reduce((s, l) => s + l.unit_cost * l.quantity, 0) : null;
  const sale = Math.max(0, o.subtotal - o.discount);
  const f = await foundingState(db, a.id, o.paid_at);
  const commission = marginCommission(sale, cost, CURRENCY_MINOR_UNITS[o.currency] ?? 2, f?.active ? f.rates.share : undefined);
  await db.query(`INSERT INTO affiliate_sales (affiliate_id, source, order_id, item, sale_amount, commission, currency_code, received_at, note, status)
      VALUES ($1,'order',$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (order_id) DO NOTHING`,
    [a.id, orderId, lines.map((l) => l.title).join('; ').slice(0, 300) || 'Order', sale, commission, o.currency, o.paid_at,
      commission == null ? 'Our cost for this order is not recorded: set the commission by hand' : commission === 0 ? 'No margin left on this order' : null, commission === 0 ? 'void' : 'waiting']);
}

/**
 * The same for our own jars and plants paid online in India (Cashfree, 27 Dec 2026): a flat share of the item price, without tax
 * or delivery, as for an order taken on WhatsApp. Idempotent on the order reference; the owner's and sandbox test orders never count.
 */
export async function affiliateOnIndiaPaid(db: pg.Pool, orderRef: string): Promise<void> {
  const o = (await db.query(`SELECT customer_email, affiliate_code, items, paid_at FROM india_orders
      WHERE order_ref=$1 AND paid_at IS NOT NULL AND affiliate_code IS NOT NULL AND NOT is_test`, [orderRef])).rows[0];
  if (!o) return;
  const a = await activeAffiliate(db, o.affiliate_code);
  if (!a || a.email.toLowerCase() === String(o.customer_email).toLowerCase()) return; // no commission on one's own order
  const lines = o.items as { id: string; name: string; lineInr: number; gstInr: number }[];
  const jars = new Set<string>(POWDER_JARS.map((j) => j.id));
  const powder = await powderRates(db);
  const f = await foundingState(db, a.id, o.paid_at);
  const each = lines.map((l) => (jars.has(l.id) ? powderCommission(l.lineInr - l.gstInr, powder?.jar) : studioCommission(l.lineInr - l.gstInr, 2, f?.active ? f.rates.plants : undefined)));
  const sale = Math.round(lines.reduce((s, l) => s + l.lineInr - l.gstInr, 0) * 100) / 100;
  const commission = each.some((c) => c === null) ? null : Math.round(each.reduce<number>((s, c) => s + c!, 0) * 100) / 100;
  await db.query(`INSERT INTO affiliate_sales (affiliate_id, source, reference, item, sale_amount, commission, currency_code, received_at, note)
      VALUES ($1,'order',$2,$3,$4,$5,'INR',$6,$7) ON CONFLICT DO NOTHING`,
    [a.id, orderRef, lines.map((l) => l.name).join('; ').slice(0, 300), sale, commission, o.paid_at, commission === null ? 'Powder rates are not set: set the commission by hand' : null]);
}

/** Moves commissions to "due" after the hold and voids those whose order fell through. Run by A38; never pays anything. */
export async function matureAffiliateSales(db: pg.Pool, now: Date): Promise<{ voided: number; due: number; dueOpen: number }> {
  // A paid India order whose credit was lost (the site restarted between the two steps) is picked up here. Safe to repeat: one sale per order.
  const missed = (await db.query(`SELECT i.order_ref FROM india_orders i JOIN affiliate_accounts a ON a.code=i.affiliate_code AND a.status='active'
      WHERE i.paid_at > $1::timestamptz - interval '14 days' AND NOT i.is_test AND i.status IN ('paid','shipped','delivered') AND lower(a.email::text) <> lower(i.customer_email)
        AND NOT EXISTS (SELECT 1 FROM affiliate_sales s WHERE s.source='order' AND s.reference=i.order_ref) ORDER BY i.paid_at LIMIT 200`, [now])).rows;
  for (const m of missed) await affiliateOnIndiaPaid(db, m.order_ref).catch((e) => console.error(`[affiliates] India order ${m.order_ref} not credited: ${(e as Error).message}`));
  let voided = (await db.query(`UPDATE affiliate_sales s SET status='void', note='order '||o.status FROM orders o
      WHERE o.id=s.order_id AND s.status IN ('waiting','due') AND o.status IN ('cancelled','refund_pending','refunded','partially_refunded')`)).rowCount ?? 0;
  voided += (await db.query(`UPDATE affiliate_sales s SET status='void', note='order '||i.status FROM india_orders i
      WHERE s.source='order' AND i.order_ref=s.reference AND s.status IN ('waiting','due') AND i.status IN ('cancelled','refunded')`)).rowCount ?? 0;
  const due = (await db.query(`UPDATE affiliate_sales s SET status='due' WHERE s.status='waiting' AND s.received_at <= $1::timestamptz - make_interval(days => $2)
      AND (s.order_id IS NULL OR EXISTS (SELECT 1 FROM orders o WHERE o.id=s.order_id AND o.status IN ('paid','fulfilment_pending','forwarded','shipped','delivered')))`,
    [now, AFFILIATE_HOLD_DAYS])).rowCount ?? 0;
  const dueOpen = Number((await db.query(`SELECT count(*) n FROM affiliate_sales WHERE status='due'`)).rows[0].n);
  if (due > 0) await db.query(`INSERT INTO owner_actions (kind, title, reason, service, created_by, dedupe_key, recommended_response)
      VALUES ('authorisation',$1,$2,'affiliates','A38',$3,$4) ON CONFLICT (dedupe_key) DO NOTHING`,
    [`Affiliate commissions ready for your approval: ${dueOpen}`, `${due} passed the ${AFFILIATE_HOLD_DAYS}-day wait today. The customers' payments were received and not refunded.`,
      `affiliate-due-${now.toISOString().slice(0, 10)}`, 'Admin → Affiliates: pay the affiliate yourself, then press Paid with the payment reference.']);
  return { voided, due, dueOpen };
}
