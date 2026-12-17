/**
 * Direct-sale operations after payment (S7, S15, S21). Automatic supplier ordering is NOT done here: the spec keeps money
 * decisions with the owner (AUTOMATIC_SUPPLIER_ORDERING_ENABLED is off and no agent has payment authority). These agents
 * watch every paid order until it is delivered or refunded and escalate anything stuck, with the exact next step.
 */
import type { AgentHandler } from '../context.js';

const hours = (d: Date | string | null, now: Date) => (d ? (now.getTime() - new Date(d).getTime()) / 3600_000 : 0);
const ref = (id: string) => id.slice(0, 8).toUpperCase();

/** A42 Order Management: paid → fulfilment_pending, margin re-check against the supplier's latest cost, escalation by age. */
export const orderManagement: AgentHandler = async (ctx) => {
  const moved = await ctx.db.query(`UPDATE orders SET status='fulfilment_pending' WHERE status='paid' AND NOT is_synthetic RETURNING id`);
  const open = (await ctx.db.query(`SELECT o.id, o.paid_at, o.total::float total, o.currency_code,
        (SELECT json_agg(json_build_object('title', p.title, 'qty', i.quantity, 'unit', i.unit_price, 'availability', f.availability,
           'cost', (f.cost_breakdown->'fixed'->>'supplierCost')::float, 'ship', f.shipping_price::float, 'status', f.status,
           'supplier', f.source_merchant, 'sku', f.source_product_id, 'contact', (SELECT u.email FROM supplier_accounts sa JOIN users u ON u.id=sa.user_id JOIN product_feeds pf ON pf.id=sa.shop_feed_id WHERE pf.merchant_name=f.source_merchant)))
           FROM order_items i JOIN offers f ON f.id=i.offer_id JOIN products p ON p.id=f.product_id WHERE i.order_id=o.id) items
      FROM orders o WHERE o.status='fulfilment_pending' AND NOT o.is_synthetic ORDER BY o.paid_at`)).rows;
  let escalated = 0, marginWarnings = 0, stockWarnings = 0;
  for (const o of open) {
    const age = hours(o.paid_at, ctx.now);
    const items = (o.items ?? []) as { title: string; qty: number; unit: number; availability: string; cost: number | null; ship: number | null; status: string; supplier: string; sku: string; contact: string | null }[];
    // Where to place it: supplier + SKU, and the email of portal suppliers (owner item 10: US suppliers from the BuySense portal).
    const placeWith = items.map((i) => `${i.qty} × ${i.title} → ${i.supplier} (SKU ${i.sku}${i.contact ? `, order by email to ${i.contact}` : ''})`).join('; ');
    const outOfStock = items.filter((i) => i.availability !== 'in_stock');
    if (outOfStock.length) {
      stockWarnings++;
      await ctx.ownerAction({ kind: 'risk', urgency: 'urgent', title: `Order ${ref(o.id)}: item no longer in stock at the supplier`, service: 'orders',
        reason: `${outOfStock.map((i) => i.title).join(', ')} shows ${outOfStock.map((i) => i.availability).join(', ')} in the latest supplier sync`,
        recommendedResponse: 'Check the supplier; if it cannot ship, refund the customer in PayPal and email them (Admin → Orders → Start refund)', dedupeKey: `a42-stock:${o.id}` });
    }
    const cost = items.reduce((s, i) => s + (i.cost ?? 0) * i.qty + (i.ship ?? 0), 0);
    if (items.every((i) => i.cost != null) && cost >= o.total) {
      marginWarnings++;
      await ctx.ownerAction({ kind: 'risk', urgency: 'urgent', title: `Order ${ref(o.id)}: supplier cost now above what the customer paid`, service: 'orders',
        reason: `Latest supplier cost + delivery ${cost.toFixed(2)} vs paid ${o.total.toFixed(2)} ${o.currency_code}`,
        recommendedResponse: 'Fulfil anyway (honour the sale) or refund with an apology; the product has been repriced by A15', dedupeKey: `a42-margin:${o.id}` });
    }
    if (age >= 24) {
      escalated++;
      await ctx.ownerAction({ kind: 'other', urgency: age >= 48 ? 'critical' : 'urgent', title: `Order ${ref(o.id)} paid ${Math.floor(age)} h ago and not yet placed with the supplier`, service: 'orders',
        reason: `Customers expect dispatch within 1–2 days; slow fulfilment leads to disputes. Place with: ${placeWith}`.slice(0, 1900), recommendedResponse: 'Place it with the supplier, then Admin → Orders → Record supplier order',
        dedupeKey: `a42-late:${o.id}:${age >= 48 ? '48' : '24'}` });
    }
  }
  return { movedToFulfilment: moved.rowCount, awaitingSupplierOrder: open.length, escalated, marginWarnings, stockWarnings,
    automaticSupplierOrdering: ctx.flags.AUTOMATIC_SUPPLIER_ORDERING_ENABLED ? 'flag is on but automatic ordering is not built; orders are placed by the owner' : 'off (owner places supplier orders)' };
};

/** A43 Shipping Management: forwarded orders without tracking, shipments with no delivery after the promised window. */
export const shippingManagement: AgentHandler = async (ctx) => {
  const noTracking = (await ctx.db.query(`SELECT o.id, so.placed_at, s.name supplier FROM orders o JOIN supplier_orders so ON so.order_id=o.id JOIN suppliers s ON s.id=so.supplier_id
      WHERE o.status='forwarded' AND NOT EXISTS (SELECT 1 FROM shipment_tracking t WHERE t.supplier_order_id=so.id) AND so.placed_at < now() - interval '72 hours'`)).rows;
  for (const r of noTracking)
    await ctx.ownerAction({ kind: 'other', urgency: 'urgent', title: `Order ${ref(r.id)}: no tracking ${Math.floor(hours(r.placed_at, ctx.now))} h after placing it with ${r.supplier}`, service: 'shipping',
      reason: 'Customers get tracking only when it is added', recommendedResponse: `Check the order at ${r.supplier}; add tracking in Admin → Orders (the customer is emailed)`, dedupeKey: `a43-notrack:${r.id}` });
  const days = Number(ctx.env.DELIVERY_FOLLOW_UP_DAYS ?? 25);
  const late = (await ctx.db.query(`SELECT id, shipped_at FROM orders WHERE status='shipped' AND shipped_at < now() - make_interval(days => $1)`, [days])).rows;
  for (const r of late)
    await ctx.ownerAction({ kind: 'risk', urgency: 'normal', title: `Order ${ref(r.id)} shipped ${Math.floor(hours(r.shipped_at, ctx.now) / 24)} days ago, not marked delivered`, service: 'shipping',
      reason: `Past the ${days}-day follow-up window (DELIVERY_FOLLOW_UP_DAYS)`, recommendedResponse: 'Check tracking; mark delivered, or contact the customer and reship/refund if lost', dedupeKey: `a43-late:${r.id}` });
  return { forwardedWithoutTracking: noTracking.length, shippedPastWindow: late.length, followUpDays: days };
};

/** A44 Return Management: every refund_pending order gets a tracked owner action until PayPal confirms the refund. */
export const returnManagement: AgentHandler = async (ctx) => {
  const pending = (await ctx.db.query(`SELECT id, total::float total, currency_code, fulfilment_note, payment_mode FROM orders WHERE status='refund_pending'`)).rows;
  for (const o of pending)
    await ctx.ownerAction({ kind: 'payment_activation', urgency: 'urgent', title: `Refund order ${ref(o.id)} (${o.currency_code} ${o.total.toFixed(2)})`, service: 'refunds',
      reason: o.fulfilment_note ? `Reason: ${o.fulfilment_note}` : 'Refund started in Admin → Orders',
      recommendedResponse: `PayPal${o.payment_mode === 'sandbox' ? ' sandbox' : ''} → Activity → this payment → Refund. The PayPal webhook then marks the order refunded; if the supplier has not shipped, cancel it there too.`,
      dedupeKey: `a44-refund:${o.id}` });
  const resolved = await ctx.db.query(`UPDATE owner_actions SET status='done', resolved_at=now() WHERE dedupe_key LIKE 'a44-refund:%' AND status IN ('open','in_progress')
      AND substring(dedupe_key from 12)::uuid IN (SELECT id FROM orders WHERE status IN ('refunded','partially_refunded')) RETURNING id`);
  return { refundsPending: pending.length, closedAfterRefund: resolved.rowCount };
};

/** A21 Supplier Performance: real order history per supplier (dispatch time, delivered share, problems) into score_breakdown. */
export const supplierPerformance: AgentHandler = async (ctx) => {
  const rows = (await ctx.db.query(`SELECT s.id, s.name,
      count(so.id)::int orders,
      avg(EXTRACT(epoch FROM (t.first_track - so.placed_at)) / 3600)::float avg_hours_to_tracking,
      count(*) FILTER (WHERE o.status='delivered')::int delivered,
      count(*) FILTER (WHERE o.status IN ('refund_pending','refunded','partially_refunded','disputed'))::int problems,
      (SELECT count(*)::int FROM offers f WHERE f.supplier_id=s.id AND f.status='active') live_offers,
      (SELECT count(*)::int FROM offers f WHERE f.supplier_id=s.id AND f.availability <> 'in_stock') out_of_stock_offers
    FROM suppliers s
    LEFT JOIN supplier_orders so ON so.supplier_id=s.id
    LEFT JOIN orders o ON o.id=so.order_id
    LEFT JOIN LATERAL (SELECT min(updated_at) first_track FROM shipment_tracking t WHERE t.supplier_order_id=so.id) t ON true
    WHERE s.api_available OR s.status IN ('verified','active')
    GROUP BY s.id, s.name`)).rows;
  for (const r of rows) {
    const breakdown = { orders: r.orders, avgHoursToTracking: r.avg_hours_to_tracking == null ? null : Math.round(r.avg_hours_to_tracking),
      deliveredShare: r.orders ? r.delivered / r.orders : null, problemShare: r.orders ? r.problems / r.orders : null,
      liveOffers: r.live_offers, outOfStockOffers: r.out_of_stock_offers, basis: r.orders ? 'order history' : 'no orders yet: not scored', at: ctx.now.toISOString() };
    // Scored only from real orders (min 5); no orders → no score rather than a guess.
    const score = r.orders >= 5 ? Math.round(100 * (0.5 * (r.delivered / r.orders) + 0.3 * (1 - r.problems / r.orders)
      + 0.2 * (r.avg_hours_to_tracking == null ? 0 : Math.max(0, 1 - r.avg_hours_to_tracking / 120)))) / 1 : null;
    await ctx.db.query(`UPDATE suppliers SET score=$2, score_breakdown=$3 WHERE id=$1`, [r.id, score, JSON.stringify(breakdown)]);
    if (r.orders >= 5 && r.problems / r.orders > 0.15)
      await ctx.ownerAction({ kind: 'risk', urgency: 'urgent', title: `Supplier ${r.name}: ${Math.round(100 * r.problems / r.orders)}% of orders had refunds or disputes`, service: 'suppliers',
        reason: `${r.problems} of ${r.orders} orders`, recommendedResponse: 'Review the products from this supplier; consider a backup supplier', dedupeKey: `a21-problems:${r.id}:${ctx.now.toISOString().slice(0, 10)}` });
  }
  return { suppliers: rows.length, scored: rows.filter((r) => r.orders >= 5).length };
};
