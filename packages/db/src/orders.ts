import type pg from 'pg';
import { sendMail } from './mail.js';

/**
 * Direct-sale order fulfilment (S7, S15). Automatic supplier ordering stays off (AUTOMATIC_SUPPLIER_ORDERING_ENABLED),
 * so the owner places each supplier order and records it here; customers get plain-text emails at each step.
 */
export async function orderLines(db: pg.Pool | pg.PoolClient, orderId: string) {
  return (await db.query(`SELECT i.id, i.quantity, i.unit_price::float unit_price, i.unit_cost::float unit_cost, p.title, p.slug, o.model, o.source_merchant,
      o.source_product_id, o.destination_url, o.supplier_id, s.name supplier_name, (o.cost_breakdown->'fixed'->>'supplierCost')::float supplier_cost,
      (o.cost_breakdown->'fixed'->>'shipping')::float supplier_shipping
    FROM order_items i JOIN offers o ON o.id=i.offer_id JOIN products p ON p.id=o.product_id LEFT JOIN suppliers s ON s.id=o.supplier_id
    WHERE i.order_id=$1 ORDER BY p.title`, [orderId])).rows;
}

const money = (n: number, c: string) => `${c} ${Number(n).toFixed(2)}`;
const brand = (env: Record<string, string | undefined>) => env.BRAND_NAME ?? 'BuySense';
const site = (env: Record<string, string | undefined>) => env.SITE_URL ?? 'https://buysense.online';

export async function sendOrderConfirmation(db: pg.Pool, env: Record<string, string | undefined>, orderId: string) {
  const o = (await db.query(`SELECT id, email, total::float total, shipping::float shipping, discount::float discount, currency_code FROM orders WHERE id=$1`, [orderId])).rows[0];
  if (!o) return null;
  const lines = await orderLines(db, orderId);
  const ref = o.id.slice(0, 8).toUpperCase();
  return sendMail(db, env, { kind: 'order_confirmation', to: o.email, relatedId: o.id, replyTo: env.SMTP_USER,
    subject: `${brand(env)} order ${ref} confirmed`,
    text: [`Thank you for your order. Your payment was received.`, '', `Order: ${ref}`,
      ...lines.map((l) => `- ${l.title} × ${l.quantity}: ${money(l.unit_price * l.quantity, o.currency_code)}`),
      `Delivery: ${money(o.shipping, o.currency_code)}`, ...(o.discount > 0 ? [`Discount: -${money(o.discount, o.currency_code)}`] : []), `Total paid: ${money(o.total, o.currency_code)}`, '',
      `We will email you the tracking details as soon as your order ships. Delivery times and returns: ${site(env)}/legal/shipping and ${site(env)}/legal/returns.`,
      `Questions? Reply to this email or use ${site(env)}/contact and quote ${ref}.`, '', brand(env)].join('\n') });
}

export async function sendOrderShipped(db: pg.Pool, env: Record<string, string | undefined>, orderId: string, t: { carrier: string; trackingNumber: string; trackingUrl?: string | null }) {
  const o = (await db.query(`SELECT id, email FROM orders WHERE id=$1`, [orderId])).rows[0];
  if (!o) return null;
  const ref = o.id.slice(0, 8).toUpperCase();
  return sendMail(db, env, { kind: 'order_shipped', to: o.email, relatedId: o.id, replyTo: env.SMTP_USER,
    subject: `${brand(env)} order ${ref} has shipped`,
    text: [`Good news: your order ${ref} is on its way.`, '', `Carrier: ${t.carrier}`, `Tracking number: ${t.trackingNumber}`,
      ...(t.trackingUrl ? [`Track it: ${t.trackingUrl}`] : []), '', `Tracking can take 1–3 days to show the first scan.`,
      `Questions? Reply to this email and quote ${ref}.`, '', brand(env)].join('\n') });
}
