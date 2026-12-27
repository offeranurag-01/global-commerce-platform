/**
 * India online checkout for OUR OWN products only (powder jars, plants, terrariums) through Cashfree (owner, 25 Dec 2026:
 * "then lets go with cashfree"). Never drop-shipped or partner items: Cashfree does not accept them.
 * - Prices and totals come from packages/core own-products-in.ts on the server; the browser sends only item ids and quantities.
 * - An order is marked paid ONLY after GET /pg/orders/{id} at Cashfree says PAID for the same amount in INR, whether we
 *   were woken by the buyer's return or by a signature-verified webhook. The return page alone never marks anything.
 * - No card or bank details pass through us: the buyer pays on Cashfree's page with the payment_session_id.
 * - Switched off unless CASHFREE_CHECKOUT is 'admin' (owner test) or 'on'.
 */
import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Req, UseGuards, BadRequestException, ForbiddenException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { z } from 'zod';
import { INDIA_SHOP, indiaShopperItems, indiaDeliveryFor, indiaDeliveryText, indiaMaxItems, indiaQuote, indiaShopItems, type IndiaQuote } from '@gacp/core';
import { activeAffiliate, affiliateOnIndiaPaid, sendMail } from '@gacp/db';
import { InjectPool } from './db.js';
import { AdminGuard, loadSession } from './auth.js';
import { decrypt, encrypt } from './security.js';
import { cashfreeConfig, cfCreateOrder, cfGetOrder, cfGetPayments, cfIsPaidFor, cfVerifyWebhook, type CashfreeConfig } from './cashfree.js';

const ORDER_LIMIT = { default: { limit: Number(process.env.FORM_RATE_LIMIT_PER_MINUTE ?? 5), ttl: 60_000 } };

const CreateBody = z.object({
  idempotencyKey: z.string().min(16).max(100),
  items: z.array(z.object({ id: z.string().min(1).max(80), quantity: z.number().int().min(1).max(20) })).min(1).max(20),
  affiliateCode: z.string().trim().max(20).optional(),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().transform((s) => s.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '')).pipe(z.string().regex(/^[6-9]\d{9}$/, 'a 10-digit Indian mobile number')),
  address: z.object({
    line1: z.string().trim().min(3).max(200), line2: z.string().trim().max(200).optional(),
    city: z.string().trim().min(2).max(100), state: z.string().trim().min(2).max(60), pincode: z.string().trim().regex(/^[1-9]\d{5}$/),
  }),
});

const site = () => (process.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '');
const inr = (n: number) => `Rs ${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

interface Row { id: string; order_ref: string; status: string; total_inr: number; cf_env: string; is_test: boolean; customer_email: string; customer_name: string; customer_phone: string; items: IndiaQuote['lines']; delivery_inr: number; gst_included_inr: number; address_enc: string; notified_at: Date | null; created_at: Date }

@Controller()
export class IndiaCheckoutController {
  constructor(@InjectPool() private db: pg.Pool) {}

  private cfg(): CashfreeConfig { return cashfreeConfig(process.env); }

  /** What the product pages need: is online payment open, and the final prices (GST included) and the one delivery charge. */
  @Get('india-checkout/config')
  async config(@Req() req?: Request) {
    const c = this.cfg();
    const all = indiaShopItems(INDIA_SHOP);
    const reasons: string[] = [];
    if (c.problem) reasons.push(c.problem);
    let adminOk = false;
    if (c.mode === 'admin' && req) { const u = await loadSession(this.db, req).catch(() => null); adminOk = !!(u?.isAdmin && u.mfaEnabled && u.mfaVerified); }
    // The owner's test may buy jars before the FSSAI number is set; shoppers may not.
    const items = adminOk ? all : indiaShopperItems(INDIA_SHOP);
    if (!items.length) reasons.push('GST rates or delivery charges are not set yet');
    const open = !reasons.length && (c.mode === 'on' || adminOk);
    if (!reasons.length && c.mode === 'admin' && !adminOk) reasons.push('India online payment is being tested by the owner');
    return {
      available: open, mode: c.env, testOnly: c.mode === 'admin' || c.env === 'sandbox',
      items: items.map((i) => {
        const plant = i.kind === 'plant';
        // Delivery for 1, 2, ... items of this product alone (the owner's per-order charge); larger orders go to WhatsApp.
        const deliveryByQty = Array.from({ length: indiaMaxItems(INDIA_SHOP, i.kind) }, (_, n) => indiaDeliveryFor(n + 1, plant, INDIA_SHOP)!);
        return { id: i.id, name: i.name, kind: i.kind, priceInr: i.priceInr, deliveryByQty, deliveryText: indiaDeliveryText(i.kind, INDIA_SHOP) };
      }), reasons,
    };
  }

  /** Is the India checkout open to shoppers? Used by /checkout/availability/IN and the Merchant Center feed (PR 168). */
  static shopperOpen(env: Record<string, string | undefined>): { open: boolean; reason: string | null; mode: string } {
    const c = cashfreeConfig(env);
    if (c.problem) return { open: false, reason: c.problem, mode: c.env };
    if (c.mode !== 'on') return { open: false, reason: 'India online payment is in the owner test (CASHFREE_CHECKOUT=admin)', mode: c.env };
    if (!indiaShopperItems(INDIA_SHOP).length) return { open: false, reason: 'GST rates or delivery charges are not set yet', mode: c.env };
    return { open: true, reason: null, mode: c.env };
  }

  @Post('india-checkout/orders') @HttpCode(201) @Throttle(ORDER_LIMIT)
  async create(@Body() body: unknown, @Req() req?: Request) {
    const c = this.cfg();
    if (c.problem) throw new ServiceUnavailableException(c.problem);
    let isTest = c.env === 'sandbox';
    let ownerTest = false;
    if (c.mode === 'admin') {
      const u = req ? await loadSession(this.db, req).catch(() => null) : null;
      if (!u?.isAdmin || !u.mfaEnabled || !u.mfaVerified) throw new ForbiddenException('India online payment is being tested by the owner; order on WhatsApp for now');
      isTest = true; ownerTest = true;
    }
    const p = CreateBody.safeParse(body);
    if (!p.success) throw new BadRequestException(p.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ').slice(0, 300));
    const o = p.data;
    let quote: IndiaQuote;
    try { quote = indiaQuote(o.items, INDIA_SHOP, { ownerTest }); } catch (e) { throw new BadRequestException((e as Error).message); }

    const existing = (await this.db.query(`SELECT order_ref, status FROM india_orders WHERE idempotency_key=$1`, [o.idempotencyKey])).rows[0];
    if (existing) {
      if (existing.status !== 'payment_pending') return { orderRef: existing.order_ref, status: existing.status };
      // Same order again (double click, retry): Cashfree's idempotency key gives back the same payment session.
    }
    const orderRef = existing?.order_ref ?? `BSIN-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${randomBytes(5).toString('hex')}`;
    if (!existing) {
      // Affiliate link: never changes the price. A wrong or suspended code is left out, never a reason to refuse an order.
      const affiliate = o.affiliateCode && !isTest ? await activeAffiliate(this.db, o.affiliateCode) : null;
      await this.db.query(`INSERT INTO india_orders (order_ref, idempotency_key, items, items_inr, gst_included_inr, delivery_inr, total_inr,
          customer_name, customer_email, customer_phone, address_enc, status, cf_env, is_test, affiliate_code)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'created',$12,$13,$14)`,
        [orderRef, o.idempotencyKey, JSON.stringify(quote.lines), quote.itemsInr, quote.gstIncludedInr, quote.deliveryInr, quote.totalInr,
          o.name, o.email.toLowerCase(), o.phone, encrypt(JSON.stringify(o.address)), c.env, isTest, affiliate?.code ?? null]);
    }
    let cf;
    try {
      cf = await cfCreateOrder(c, {
        orderId: orderRef, amount: quote.totalInr, idempotencyKey: createHash('sha256').update(o.idempotencyKey).digest('hex').slice(0, 36),
        customerId: `c${createHash('sha256').update(o.phone).digest('hex').slice(0, 30)}`, phone: o.phone, name: o.name, email: o.email,
        returnUrl: `${site()}/checkout/india/return?order_id=${orderRef}`, notifyUrl: `${site()}/api/india-checkout/webhook`,
        note: `BuySense order ${orderRef}`,
      });
    } catch (e) {
      await this.db.query(`UPDATE india_orders SET status='failed', updated_at=now() WHERE order_ref=$1 AND status='created'`, [orderRef]);
      console.error('[india-checkout] create failed', orderRef, (e as Error).message);
      throw new ServiceUnavailableException('The payment page could not be opened. Please try again, or order on WhatsApp.');
    }
    if (!cf.payment_session_id || Math.abs(Number(cf.order_amount) - quote.totalInr) >= 0.005) throw new ServiceUnavailableException('The payment page could not be opened.');
    await this.db.query(`UPDATE india_orders SET status='payment_pending', cf_order_id=$2, updated_at=now() WHERE order_ref=$1 AND status IN ('created','payment_pending')`,
      [orderRef, cf.cf_order_id != null ? String(cf.cf_order_id) : null]);
    return { orderRef, paymentSessionId: cf.payment_session_id, mode: c.env, totalInr: quote.totalInr, testOnly: isTest };
  }

  /** The return page asks here. We read the order back from Cashfree; the page itself proves nothing. */
  @Get('india-checkout/orders/:ref')
  async status(@Param('ref') ref: string) {
    if (!/^[A-Za-z0-9_-]{3,45}$/.test(ref)) throw new BadRequestException();
    let row = await this.row(ref);
    if (!row) throw new NotFoundException();
    if (row.status === 'payment_pending' || row.status === 'created') { await this.verify(row); row = (await this.row(ref))!; }
    return {
      orderRef: row.order_ref, status: row.status, totalInr: Number(row.total_inr), testOnly: row.is_test,
      items: row.items.map((l) => ({ name: l.name, quantity: l.quantity, lineInr: l.lineInr })), deliveryInr: Number(row.delivery_inr),
    };
  }

  /** Cashfree's webhook. Signature over the raw bytes, then the order is read back from Cashfree before anything changes. */
  @Post('india-checkout/webhook') @HttpCode(200)
  async webhook(@Req() req: Request & { rawBody?: Buffer }, @Headers('x-webhook-timestamp') ts?: string, @Headers('x-webhook-signature') sig?: string) {
    const c = this.cfg();
    if (!c.secret) return { ok: true, ignored: 'not configured' };
    const raw = req.rawBody;
    if (!raw || !cfVerifyWebhook(c.secret, raw, ts, sig)) return { ok: true, ignored: 'signature not verified' };
    let ev: { type?: string; data?: { order?: { order_id?: string }; payment?: { cf_payment_id?: string | number } } };
    try { ev = JSON.parse(raw.toString('utf8')); } catch { return { ok: true, ignored: 'bad json' }; }
    const ref = ev.data?.order?.order_id;
    const type = String(ev.type ?? 'unknown').slice(0, 80);
    const key = `${type}:${ref ?? ''}:${ev.data?.payment?.cf_payment_id ?? ''}`;
    const ins = await this.db.query(`INSERT INTO cashfree_webhook_events (event_key, event_type, order_ref) VALUES ($1,$2,$3) ON CONFLICT (event_key) DO NOTHING`, [key, type, ref ?? null]);
    if (!ins.rowCount) return { ok: true, duplicate: true };
    const row = ref && /^[A-Za-z0-9_-]{3,45}$/.test(ref) ? await this.row(ref) : null;
    if (row && (row.status === 'payment_pending' || row.status === 'created' || row.status === 'failed')) await this.verify(row);
    return { ok: true };
  }

  private async row(ref: string): Promise<Row | null> {
    return (await this.db.query(`SELECT id, order_ref, status, total_inr::float total_inr, cf_env, is_test, customer_email, customer_name, customer_phone, items,
        delivery_inr::float delivery_inr, gst_included_inr::float gst_included_inr, address_enc, notified_at, created_at FROM india_orders WHERE order_ref=$1`, [ref])).rows[0] ?? null;
  }

  /** The one place an India order becomes paid: Cashfree's own record, same amount, same currency, same environment. */
  private async verify(row: Row): Promise<void> {
    const c = this.cfg();
    if (!c.appId || !c.secret || c.env !== row.cf_env) return;
    let cf;
    try { cf = await cfGetOrder(c, row.order_ref); } catch (e) { console.error('[india-checkout] verify failed', row.order_ref, (e as Error).message); return; }
    if (cfIsPaidFor(cf, Number(row.total_inr))) {
      const pay = (await cfGetPayments(c, row.order_ref)).find((x) => x.payment_status === 'SUCCESS');
      const up = await this.db.query(`UPDATE india_orders SET status='paid', paid_at=now(), cf_payment_id=$2, updated_at=now()
          WHERE id=$1 AND status IN ('created','payment_pending','failed') RETURNING id`, [row.id, pay?.cf_payment_id != null ? String(pay.cf_payment_id) : null]);
      if (up.rowCount) {
        await affiliateOnIndiaPaid(this.db, row.order_ref).catch((e) => console.error(`[affiliates] India order ${row.order_ref} not credited: ${(e as Error).message}`));
        await this.notifyPaid(row);
      }
    } else if (cf.order_status === 'PAID') {
      console.error('[india-checkout] amount or currency mismatch, not marked paid', row.order_ref);
    } else if (cf.order_status === 'EXPIRED' || cf.order_status === 'TERMINATED') {
      await this.db.query(`UPDATE india_orders SET status='expired', updated_at=now() WHERE id=$1 AND status IN ('created','payment_pending')`, [row.id]);
    }
  }

  private async notifyPaid(row: Row) {
    const lines = row.items.map((l) => `- ${l.name} x ${l.quantity}: ${inr(l.lineInr)}`).join('\n');
    const money = `${lines}\nDelivery: ${inr(Number(row.delivery_inr))}\nTotal paid: ${inr(Number(row.total_inr))}${Number(row.gst_included_inr) > 0 ? ` (includes GST of ${inr(Number(row.gst_included_inr))})` : ''}`;
    const test = row.is_test ? '[TEST] ' : '';
    await sendMail(this.db, process.env, { kind: 'order_confirmation', to: row.customer_email, relatedId: row.id,
      subject: `${test}Your BuySense order ${row.order_ref} is paid`,
      text: `Hello ${row.customer_name},\n\nThank you. We have received your payment for order ${row.order_ref}.\n\n${money}\n\nWe will message you on ${row.customer_phone} when it is packed and sent. Questions: reply to this email.\n\nBuySense` }).catch(() => undefined);
    const owner = (process.env.OWNER_REPORT_EMAIL ?? process.env.ADMIN_BOOTSTRAP_EMAIL ?? '').trim();
    if (owner) {
      let addr = '';
      try { const a = JSON.parse(decrypt(row.address_enc)); addr = [a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(', '); } catch { addr = '(see Admin)'; }
      await sendMail(this.db, process.env, { kind: 'owner_alert', to: owner, relatedId: row.id,
        subject: `${test}India order paid: ${row.order_ref}, ${inr(Number(row.total_inr))}`,
        text: `${row.is_test ? 'TEST payment (not a sale).\n\n' : ''}Order ${row.order_ref}, paid through Cashfree and checked with Cashfree.\n\n${money}\n\nDeliver to: ${row.customer_name}, ${row.customer_phone}\n${addr}\nEmail: ${row.customer_email}` }).catch(() => undefined);
    }
    await this.db.query(`UPDATE india_orders SET notified_at=now() WHERE id=$1`, [row.id]);
  }
}

@Controller('admin/india-orders')
@UseGuards(AdminGuard)
export class IndiaOrdersAdminController {
  constructor(@InjectPool() private db: pg.Pool) {}

  /** Paid and open India orders, newest first, with the delivery address for the owner to send them. */
  @Get()
  async list(@Query('status') status?: string) {
    const st = status && /^[a-z_]{3,20}$/.test(status) ? status : null;
    // 25 Dec: what happened to each order, for the owner's test and for support: Cashfree's payment id, the webhooks that
    // arrived (signature checked), and whether the buyer's email and the owner alert were accepted by the mail server.
    const rows = (await this.db.query(`SELECT o.order_ref, o.status, o.items, o.total_inr::float total_inr, o.delivery_inr::float delivery_inr, o.customer_name, o.customer_phone, o.customer_email,
        o.address_enc, o.cf_env, o.is_test, o.paid_at, o.created_at, o.notified_at, (o.cf_payment_id IS NOT NULL) cf_payment_recorded,
        (SELECT coalesce(json_agg(json_build_object('type', w.event_type, 'at', w.received_at) ORDER BY w.received_at), '[]') FROM cashfree_webhook_events w WHERE w.order_ref=o.order_ref) webhooks,
        (SELECT coalesce(json_agg(json_build_object('kind', l.kind, 'to', l.to_email, 'status', l.status, 'error', l.error, 'at', l.sent_at) ORDER BY l.sent_at), '[]') FROM email_log l
          WHERE l.related_id=o.id::text AND l.kind IN ('order_confirmation','owner_alert')) emails
      FROM india_orders o WHERE ($1::text IS NULL OR o.status=$1) ORDER BY o.created_at DESC LIMIT 200`, [st])).rows;
    return rows.map(({ address_enc, ...r }) => {
      let address = null; try { address = JSON.parse(decrypt(address_enc)); } catch { /* unreadable with this key */ }
      return { ...r, address };
    });
  }

  /** Mark a paid order as sent or delivered (owner's own action). Payment status is never set here. */
  @Post(':ref/status') @HttpCode(200)
  async setStatus(@Param('ref') ref: string, @Body() body: { status?: string }) {
    if (!['shipped', 'delivered'].includes(body?.status ?? '')) throw new BadRequestException('status must be shipped or delivered');
    const from = body.status === 'shipped' ? ['paid'] : ['paid', 'shipped'];
    const r = await this.db.query(`UPDATE india_orders SET status=$2, updated_at=now() WHERE order_ref=$1 AND status = ANY($3) RETURNING order_ref`, [ref, body.status, from]);
    if (!r.rowCount) throw new NotFoundException('no paid order with that reference');
    return { ok: true };
  }
}
