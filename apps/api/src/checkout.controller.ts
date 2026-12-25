/**
 * Direct checkout (S15) for dropship / digital / print-on-demand offers.
 * - Prices, shipping and totals come from the database, never from the browser.
 * - An order is marked paid ONLY from a verified server-side capture or a signature-verified
 *   webhook whose amount and currency match the order (S15.10, AC24). Never from a return page.
 * - Idempotency key on order creation and PayPal-Request-Id on create/capture (S27.8).
 * - Every precondition of the S7.6 gate is checked; failures return the reason (no fake checkout).
 */
import { Body, Controller, Headers, HttpCode, Param, Post, Req, Query, BadRequestException, ConflictException, NotFoundException, ForbiddenException, Get } from '@nestjs/common';
import type { Request } from 'express';
import { loadSession } from './auth.js';
import type pg from 'pg';
import { z } from 'zod';
import { sumFixed, sumVariable, CURRENCY_MINOR_UNITS, directSaleBlockers, flagsFromEnv, selectPaymentProvider } from '@gacp/core';
import { InjectPool } from './db.js';
import { IndiaCheckoutController } from './india-checkout.controller.js';
import { encrypt } from './security.js';
import { sendOrderConfirmation, computeOrderDiscount, referralOnPaid, activeAffiliate, affiliateOnPaid } from '@gacp/db';
import { captureOrder, createOrder, formatAmount, paypalConfig, verifyWebhook, type PayPalOrder } from './paypal.js';

const DIRECT_MODELS = ['dropship', 'digital', 'print_on_demand'];

const CreateBody = z.object({
  email: z.string().email().max(254),
  country: z.string().regex(/^[A-Z]{2}$/),
  idempotencyKey: z.string().min(16).max(100),
  referralCode: z.string().trim().max(20).optional(),
  voucherCode: z.string().trim().max(20).optional(),
  affiliateCode: z.string().trim().max(20).optional(),
  /** Owner's sandbox test purchase (checklist 1: verify payment, callbacks, confirmation). Admin + MFA session only; order is marked test data. */
  testMode: z.boolean().optional(),
  items: z.array(z.object({ offerId: z.string().uuid(), quantity: z.number().int().min(1).max(20) })).min(1).max(20),
  shippingAddress: z.object({
    name: z.string().min(1).max(120), line1: z.string().min(1).max(200), line2: z.string().max(200).optional(),
    city: z.string().min(1).max(100), region: z.string().max(100).optional(), postalCode: z.string().max(20), country: z.string().regex(/^[A-Z]{2}$/),
  }).optional(),
});

async function ownerAction(db: pg.Pool | pg.PoolClient, a: { kind: string; title: string; reason: string; urgency?: string; dedupeKey: string; recommended?: string }) {
  await db.query(`INSERT INTO owner_actions (kind, title, reason, service, urgency, created_by, dedupe_key, recommended_response)
                  VALUES ($1,$2,$3,'payments',$4,'checkout',$5,$6) ON CONFLICT (dedupe_key) DO NOTHING`,
    [a.kind, a.title, a.reason, a.urgency ?? 'normal', a.dedupeKey, a.recommended ?? null]);
}

/**
 * Owner item 15 (17 Dec): contribution margin per order. Each line keeps its estimated variable cost per unit at the moment of
 * sale: supplier cost + delivery + packaging + fixed payment fee + duties, plus the percentage costs (payment processing, FX,
 * return/replacement provision, risk reserve) of the price paid. From the offer's own cost breakdown; null when it has none.
 */
export function unitCost(cb: { fixed?: Record<string, number>; rates?: Record<string, number> } | null, price: number): number | null {
  if (!cb?.fixed || !cb.rates) return null;
  try {
    const v = sumFixed(cb.fixed as never) + price * sumVariable(cb.rates as never);
    return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
  } catch { return null; }
}

@Controller()
export class CheckoutController {
  constructor(@InjectPool() private db: pg.Pool) {}

  private env() { return process.env; }

  /** Lets the storefront show whether checkout exists for a country, and why not. */
  @Get('checkout/availability/:country')
  async availability(@Param('country') country: string) {
    if (!/^[A-Z]{2}$/.test(country)) throw new BadRequestException();
    // India: our own products through Cashfree (25 Dec). Live only when the owner has switched it on with production keys
    // and the GST rates and delivery charge are set; the Merchant Center India feed (PR 168) waits for this.
    if (country === 'IN') {
      const s = IndiaCheckoutController.shopperOpen(this.env());
      return { available: s.open, provider: s.open ? 'cashfree' : null, mode: s.open ? 'live' : null, scope: 'own-products', reasons: s.reason ? [s.reason] : [] };
    }
    const route = selectPaymentProvider(country, flagsFromEnv(this.env()), this.env());
    const blockers = await this.gateBlockers(country, route.provider !== null);
    return { available: blockers.length === 0, provider: route.provider, mode: route.mode, reasons: blockers };
  }

  /**
   * Order summary for the checkout page (product, photo, variant, unit price, subtotal, shipping, tax, total).
   * Same price rules as order creation; read-only, so the page can show what PayPal will charge before paying.
   * Vouchers/referral discounts are applied when the order is created and shown on the PayPal page.
   */
  @Get('checkout/quote/:offerId')
  async quote(@Param('offerId') offerId: string, @Query('country') countryQ?: string, @Query('qty') qtyQ?: string) {
    if (!/^[0-9a-f-]{36}$/.test(offerId)) throw new BadRequestException();
    const country = /^[A-Z]{2}$/.test(countryQ ?? '') ? countryQ! : 'US';
    const quantity = Math.min(20, Math.max(1, Math.floor(Number(qtyQ) || 1)));
    const x = (await this.db.query(`
      SELECT o.id, o.model, o.price::float price, o.list_price::float list_price, o.currency_code, o.country_code, o.availability, o.status, o.location_eligibility, o.delivery_info,
             (CASE WHEN o.model IN ('dropship','print_on_demand') AND o.cost_breakdown IS NOT NULL THEN 0 ELSE o.shipping_price END)::float shipping,
             p.title, p.slug, v.attributes variant,
             (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1) image
        FROM offers o JOIN products p ON p.id = o.product_id LEFT JOIN product_variants v ON v.id = o.variant_id
       WHERE o.id = $1`, [offerId])).rows[0];
    if (!x || !DIRECT_MODELS.includes(x.model)) throw new NotFoundException('offer not found');
    const reasons: string[] = [];
    if (x.status !== 'active' || x.availability !== 'in_stock') reasons.push('This item is not available right now.');
    if (x.country_code !== country && !(x.location_eligibility ?? []).includes(country)) reasons.push(`This item does not ship to ${country}.`);
    const mu = CURRENCY_MINOR_UNITS[x.currency_code] ?? 2;
    const round = (n: number) => Math.round(n * 10 ** mu) / 10 ** mu;
    const subtotal = round(x.price * quantity);
    const shipping = x.model === 'digital' ? 0 : x.shipping;
    const tax = 0; // same as order creation: no tax is added at checkout
    const variant = x.variant && typeof x.variant === 'object' ? Object.entries(x.variant as Record<string, unknown>).map(([k, val]) => `${k}: ${String(val)}`).join(', ') || null : null;
    return {
      offerId: x.id, title: x.title, slug: x.slug, image: x.image ?? null, variant, model: x.model,
      currency: x.currency_code, unitPrice: x.price, listPrice: x.list_price, quantity, subtotal,
      shipping: shipping == null ? null : round(shipping), shippingIncluded: shipping === 0 && x.model !== 'digital',
      tax, total: shipping == null ? null : round(subtotal + shipping + tax), deliveryInfo: x.delivery_info ?? null,
      available: reasons.length === 0, reasons,
    };
  }

  private async gateBlockers(country: string, paymentConfigured: boolean, offerChecks?: { deliveryCostKnown: boolean; profitabilityPositive: boolean }, adminSandboxTest = false) {
    const flags = flagsFromEnv(this.env());
    const c = (await this.db.query(`SELECT direct_sales_enabled FROM countries WHERE code=$1`, [country])).rows[0];
    const ready = (await this.db.query(`SELECT value FROM system_settings WHERE key='direct_sale_readiness'`)).rows[0]?.value ?? {};
    const b = directSaleBlockers({
      flags, paymentConfigured,
      supplierOrderingVerified: !!ready.supplierOrderingVerified,
      deliveryCostKnown: offerChecks?.deliveryCostKnown ?? true,
      returnResponsibilityEstablished: !!ready.returnResponsibilityEstablished,
      taxRequirementsAddressed: !!ready.taxRequirementsAddressed,
      fundingLimitsConfigured: !!ready.fundingLimitsConfigured && Number(ready.maxOrderValueUsd) > 0,
      profitabilityPositive: offerChecks?.profitabilityPositive ?? true,
      countryDirectSalesEnabled: !!c?.direct_sales_enabled,
    });
    // Production shoppers cannot pay on PayPal sandbox: say so instead of opening a test checkout (16 Dec).
    if (paymentConfigured && !adminSandboxTest && process.env.NODE_ENV === 'production' && process.env.ALLOW_SANDBOX_CHECKOUT !== 'true'
      && selectPaymentProvider(country, flags, this.env()).mode !== 'live') b.push('payments are in PayPal sandbox (test) mode: set PAYPAL_ENV=live and PAYPAL_LIVE_ENABLED=true with live keys');
    return b;
  }

  @Post('checkout/orders')
  async create(@Body() body: unknown, @Req() req?: Request): Promise<Record<string, unknown>> {
    const p = CreateBody.safeParse(body);
    if (!p.success) throw new BadRequestException('invalid order');
    const o = p.data;
    const env = this.env();
    let test = false;
    if (o.testMode) {
      const u = req ? await loadSession(this.db, req) : null;
      if (!u?.isAdmin || !u.mfaEnabled || !u.mfaVerified) throw new ForbiddenException('test checkout is for the signed-in owner only');
      test = true;
    }
    const existing = (await this.db.query(`SELECT id, paypal_order_id, status FROM orders WHERE idempotency_key=$1`, [o.idempotencyKey])).rows[0];
    if (existing) return { orderId: existing.id, paypalOrderId: existing.paypal_order_id, status: existing.status, duplicate: true };

    const route = selectPaymentProvider(o.country, flagsFromEnv(env), env);
    if (!route.provider) throw new ConflictException({ reasons: [route.reason] });
    if (route.provider !== 'paypal') throw new ConflictException({ reasons: ['BillDesk checkout is not built yet: awaiting merchant approval and API documentation'] });
    if (test && route.mode !== 'sandbox') throw new ConflictException({ reasons: ['payments are live: test with a real small order and refund it in PayPal'] });

    const offers = (await this.db.query(`
      SELECT o.id, o.model, o.price::float price,
             -- Our own (supplier/POD) prices already include delivery (A15 prices over supplier cost + shipping): never charge it twice.
             (CASE WHEN o.model IN ('dropship','print_on_demand') AND o.cost_breakdown IS NOT NULL THEN 0 ELSE o.shipping_price END)::float shipping, o.min_price::float min_price, o.currency_code, o.country_code,
             o.availability, o.status, o.is_synthetic, o.location_eligibility, o.cost_breakdown
        FROM offers o WHERE o.id = ANY($1::uuid[])`, [o.items.map((i) => i.offerId)])).rows;
    if (offers.length !== new Set(o.items.map((i) => i.offerId)).size) throw new NotFoundException('offer not found');
    const problems: string[] = [];
    for (const off of offers) {
      if (!DIRECT_MODELS.includes(off.model)) problems.push(`${off.id}: affiliate offers are bought on the merchant's site`);
      if (off.status !== 'active' || off.availability !== 'in_stock') problems.push(`${off.id}: not available`);
      if (off.is_synthetic && env.NODE_ENV === 'production') problems.push(`${off.id}: test data`);
      if (off.country_code !== o.country && !(off.location_eligibility ?? []).includes(o.country)) problems.push(`${off.id}: not sold to ${o.country}`);
      if (off.min_price != null && off.price < off.min_price) problems.push(`${off.id}: price below minimum contribution`);
    }
    const currencies = new Set(offers.map((x) => x.currency_code));
    if (currencies.size !== 1) problems.push('items must share one currency');
    const deliveryCostKnown = offers.every((x) => x.model === 'digital' || x.shipping != null);
    const blockers = await this.gateBlockers(o.country, true, { deliveryCostKnown, profitabilityPositive: !problems.some((x) => x.includes('minimum')) }, test);
    if (blockers.length || problems.length) throw new ConflictException({ reasons: [...blockers, ...problems] });
    if (offers.some((x) => x.model !== 'digital') && !o.shippingAddress) throw new BadRequestException('shipping address required');

    const currency = [...currencies][0] as string;
    const mu = CURRENCY_MINOR_UNITS[currency] ?? 2;
    const qty = new Map(o.items.map((i) => [i.offerId, i.quantity]));
    const round = (n: number) => Math.round(n * 10 ** mu) / 10 ** mu;
    const subtotal = round(offers.reduce((s, x) => s + x.price * qty.get(x.id)!, 0));
    const shipping = round(offers.reduce((s, x) => s + (x.shipping ?? 0), 0));
    const tax = 0; // taxes are configured by the owner before taxRequirementsAddressed is confirmed
    // A38 referral / voucher discount, capped so no line goes below its minimum-margin price.
    const fxUsd = currency === 'USD' ? 1 : (await this.db.query(`SELECT rate::float FROM exchange_rates WHERE base='USD' AND quote=$1 ORDER BY fetched_at DESC LIMIT 1`, [currency])).rows[0]?.rate ?? null;
    const disc = (o.referralCode || o.voucherCode)
      ? await computeOrderDiscount(this.db, { email: o.email, currency, usdToOrder: fxUsd, subtotal, minorUnits: mu, referralCode: o.referralCode, voucherCode: o.voucherCode,
          lines: offers.map((x) => ({ price: x.price, minPrice: x.min_price, quantity: qty.get(x.id)! })) })
      : { discount: 0, referralDiscount: 0, voucherDiscount: 0, referralCode: null, voucherCode: null, notes: [] as string[] };
    const discount = round(disc.discount);
    const total = round(subtotal + shipping + tax - discount);

    const ready = (await this.db.query(`SELECT value FROM system_settings WHERE key='direct_sale_readiness'`)).rows[0]?.value ?? {};
    const fx = (await this.db.query(`SELECT rate::float FROM exchange_rates WHERE base='USD' AND quote=$1 ORDER BY fetched_at DESC LIMIT 1`, [currency])).rows[0]?.rate;
    const totalUsd = currency === 'USD' ? total : fx ? total / fx : null;
    if (totalUsd == null) throw new ConflictException({ reasons: [`no exchange rate for ${currency} to check the order limit`] });
    if (totalUsd > Number(ready.maxOrderValueUsd)) throw new ConflictException({ reasons: ['order exceeds the owner-approved maximum order value'] });

    // Affiliate link (owner 24 Dec): never changes the price. A refer-a-friend order earns the referral reward instead.
    const affiliate = o.affiliateCode && !disc.referralCode && !test ? await activeAffiliate(this.db, o.affiliateCode) : null;

    const client = await this.db.connect();
    let orderId: string;
    try {
      await client.query('BEGIN');
      orderId = (await client.query(`INSERT INTO orders (email, country_code, currency_code, subtotal, shipping, tax, total, status, idempotency_key, shipping_address_enc, payment_provider, payment_mode,
          discount, referral_discount, voucher_discount, referral_code, voucher_code, is_synthetic, affiliate_code)
        VALUES ($1,$2,$3,$4,$5,$6,$7,'created',$8,$9,'paypal',$10,$11,$12,$13,$14,$15,$16,$17) RETURNING id`,
        [o.email, o.country, currency, subtotal, shipping, tax, total, o.idempotencyKey, o.shippingAddress ? encrypt(JSON.stringify(o.shippingAddress)) : null, route.mode,
          discount, disc.referralDiscount, disc.voucherDiscount, disc.referralCode, disc.voucherCode, test, affiliate?.code ?? null])).rows[0].id;
      for (const x of offers)
        await client.query(`INSERT INTO order_items (order_id, offer_id, quantity, unit_price, unit_cost) VALUES ($1,$2,$3,$4,$5)`, [orderId, x.id, qty.get(x.id), x.price, unitCost(x.cost_breakdown, x.price)]);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      if ((e as { code?: string }).code === '23505') return this.create(body); // concurrent duplicate: return the first
      throw e;
    } finally { client.release(); }

    const site = env.SITE_URL ?? 'https://buysense.online';
    const pp = await createOrder(paypalConfig(env, route.mode === 'live'), {
      orderId, currency, total: formatAmount(total, mu), itemTotal: formatAmount(subtotal, mu), shipping: formatAmount(shipping, mu), tax: formatAmount(tax, mu), discount: formatAmount(discount, mu),
      requestId: `create-${o.idempotencyKey}`, returnUrl: `${site}/checkout/return?order=${orderId}`, cancelUrl: `${site}/checkout/cancel?order=${orderId}`,
    });
    await this.db.query(`UPDATE orders SET paypal_order_id=$2, status='payment_pending' WHERE id=$1`, [orderId, pp.id]);
    const approve = pp.links?.find((l) => l.rel === 'payer-action' || l.rel === 'approve')?.href ?? null;
    return { orderId, paypalOrderId: pp.id, approveUrl: approve, total, discount, discountNotes: disc.notes, currency, mode: route.mode, test };
  }

  /** Called after the buyer approves on PayPal. The capture response, not the browser, decides "paid". */
  @Post('checkout/orders/:id/capture')
  @HttpCode(200)
  async capture(@Param('id') id: string) {
    if (!z.string().uuid().safeParse(id).success) throw new BadRequestException();
    const order = (await this.db.query(`SELECT id, status, paypal_order_id, total::float total, currency_code, payment_mode, is_synthetic FROM orders WHERE id=$1`, [id])).rows[0];
    if (!order?.paypal_order_id) throw new NotFoundException();
    if (order.status === 'paid' || order.status === 'fulfilment_pending') return { orderId: id, status: order.status };
    const pp = await captureOrder(paypalConfig(this.env(), order.payment_mode === 'live'), order.paypal_order_id, `capture-${id}`);
    return { orderId: id, status: await this.applyCapture(order, pp, true) };
  }

  private async applyCapture(order: { id: string; total: number; currency_code: string; is_synthetic?: boolean }, pp: PayPalOrder, verified: boolean): Promise<string> {
    const cap = pp.purchase_units?.[0]?.payments?.captures?.[0];
    const mu = CURRENCY_MINOR_UNITS[order.currency_code] ?? 2;
    const amountOk = cap && cap.amount.currency_code === order.currency_code && Math.abs(Number(cap.amount.value) - order.total) < 10 ** -mu / 2;
    await this.db.query(`INSERT INTO payment_events (provider, provider_event_id, event_type, order_id, amount, currency_code, signature_verified, payload, processed_at)
      VALUES ('paypal',$1,'CAPTURE_RESPONSE',$2,$3,$4,$5,$6,now()) ON CONFLICT (provider, provider_event_id) DO NOTHING`,
      [`capture-response:${cap?.id ?? pp.id}`, order.id, cap ? Number(cap.amount.value) : null, cap?.amount.currency_code ?? null, verified, JSON.stringify(pp)]);
    if (pp.status === 'COMPLETED' && cap?.status === 'COMPLETED' && amountOk && verified) {
      const r = await this.db.query(`UPDATE orders SET status='paid', paid_at=now(), provider_capture_id=$2 WHERE id=$1 AND status IN ('created','payment_pending') RETURNING id`, [order.id, cap.id]);
      if (r.rowCount) {
        if (order.is_synthetic) {
          // Owner's sandbox test: confirm the email path works, never ask anyone to fulfil it.
          await sendOrderConfirmation(this.db, this.env(), order.id).catch(() => null);
          return 'paid';
        }
        await ownerAction(this.db, { kind: 'other', title: `New paid order ${order.id.slice(0, 8).toUpperCase()} to fulfil`, reason: `Payment captured: ${cap.amount.value} ${cap.amount.currency_code}`, dedupeKey: `order-paid:${order.id}`, recommended: 'Admin → Orders: place the supplier order, then record it (automatic supplier ordering is off)' });
        // Customer confirmation; a mail failure never undoes a verified payment.
        await referralOnPaid(this.db, order.id).catch(() => null);
        await affiliateOnPaid(this.db, order.id).catch((e) => console.error(`[affiliates] order ${order.id} not credited: ${(e as Error).message}`));
        await sendOrderConfirmation(this.db, this.env(), order.id).catch(() => null);
        // Order Management (A42) is event-driven: queue it for the next agent tick.
        await this.db.query(`INSERT INTO agent_tasks (agent_code, created_by, kind, dedupe_key) VALUES ('A42','api','run_now',$1) ON CONFLICT (dedupe_key) DO NOTHING`, [`a42-paid:${order.id}`]).catch(() => null);
      }
      return 'paid';
    }
    if (cap && !amountOk) {
      await this.db.query(`UPDATE orders SET status='disputed' WHERE id=$1`, [order.id]);
      await ownerAction(this.db, { kind: 'risk', urgency: 'critical', title: `Payment amount mismatch on order ${order.id.slice(0, 8)}`, reason: `Captured ${cap.amount.value} ${cap.amount.currency_code}, expected ${order.total} ${order.currency_code}`, dedupeKey: `order-mismatch:${order.id}` });
      return 'disputed';
    }
    return 'payment_pending';
  }

  /** PayPal webhooks: signature verified with PayPal before anything changes (S15). Replays are ignored. */
  @Post('webhooks/paypal')
  @HttpCode(200)
  async webhook(@Body() event: { id?: string; event_type?: string; resource?: Record<string, any> }, @Headers() headers: Record<string, string>) {
    if (!event?.id || !event.event_type) throw new BadRequestException();
    const env = this.env();
    const live = env.PAYPAL_ENV === 'live' && flagsFromEnv(env).PAYPAL_LIVE_ENABLED;
    let verified = false;
    try { verified = await verifyWebhook(paypalConfig(env, live), headers, event); } catch { verified = false; }
    const res = event.resource ?? {};
    const orderId: string | null = res.custom_id ?? res.purchase_units?.[0]?.custom_id ?? null;
    const ins = await this.db.query(`INSERT INTO payment_events (provider, provider_event_id, event_type, order_id, amount, currency_code, signature_verified, payload)
      VALUES ('paypal',$1,$2,$3,$4,$5,$6,$7) ON CONFLICT (provider, provider_event_id) DO NOTHING RETURNING id`,
      [event.id, event.event_type, orderId && z.string().uuid().safeParse(orderId).success ? orderId : null, res.amount?.value ? Number(res.amount.value) : null, res.amount?.currency_code ?? null, verified, JSON.stringify(event)]);
    if (!ins.rowCount) return { ok: true, duplicate: true };
    if (!verified) return { ok: true, ignored: 'signature not verified' };
    const order = orderId ? (await this.db.query(`SELECT id, total::float total, currency_code, status, is_synthetic FROM orders WHERE id=$1`, [orderId])).rows[0] : null;
    if (order) {
      if (event.event_type === 'PAYMENT.CAPTURE.COMPLETED')
        await this.applyCapture(order, { id: res.id, status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ id: res.id, status: res.status, amount: res.amount }] } }] }, true);
      else if (event.event_type === 'PAYMENT.CAPTURE.REFUNDED')
        await this.db.query(`UPDATE orders SET status='refunded' WHERE id=$1`, [order.id]);
      else if (event.event_type === 'PAYMENT.CAPTURE.DENIED' || event.event_type === 'PAYMENT.CAPTURE.REVERSED')
        await this.db.query(`UPDATE orders SET status='cancelled' WHERE id=$1 AND status IN ('created','payment_pending')`, [order.id]);
    }
    if (event.event_type?.startsWith('CUSTOMER.DISPUTE'))
      await ownerAction(this.db, { kind: 'dispute', urgency: 'urgent', title: 'PayPal dispute opened', reason: `${event.event_type} ${event.id}`, dedupeKey: `dispute:${event.id}`, recommended: 'Respond in the PayPal Resolution Center' });
    await this.db.query(`UPDATE payment_events SET processed_at=now() WHERE provider='paypal' AND provider_event_id=$1`, [event.id]);
    return { ok: true };
  }
}
