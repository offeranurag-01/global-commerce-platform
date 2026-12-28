/**
 * BuySense's own affiliate programme (owner 24 Dec 2026). Free sign-up gives a code and links at once. Only items BuySense sells
 * itself earn. Code here records sales and amounts; it never pays: the owner pays by hand and then marks the commission paid.
 */
import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, UseGuards, BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { activeAffiliate, foundingRates, foundingState, powderRates } from '@gacp/db';
import { AFFILIATE_FOUNDING_KEY, AFFILIATE_FOUNDING_SEATS, AFFILIATE_HOLD_DAYS, AFFILIATE_STUDIO_RATE, AFFILIATE_TERMS, CURRENCY_MINOR_UNITS, foundingRateLines, isServedCountry, marginCommission, studioCommission, AFFILIATE_POWDER_KEY, powderCommission, type AffiliateFoundingRates, type AffiliatePowderRates } from '@gacp/core';
import { InjectPool } from './db.js';
import { AdminGuard, audit, loadSession, type SessionUser } from './auth.js';
import { unitCost } from './checkout.controller.js';
import { loadBuyer } from './account.controller.js';
import { joinAffiliate, plainName, rateLines, sendWelcome } from './affiliate-accounts.js';

const FORM_LIMIT = { default: { limit: 10, ttl: 60_000 } }; // mobile networks share one address between many people
const Uuid = z.string().uuid();
const PAGE = 50;
const TOKEN = /^[a-f0-9]{48}$/;
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|curl|wget|python|axios|node-fetch|undici/i;
/** The day a commission can first be paid: the end of the wait after the customer's payment. */
const DUE_ON = `received_at + interval '${AFFILIATE_HOLD_DAYS} days'`;
/** Only a due commission on an order that is still paid (not refunded) can be marked paid. */
const PAYABLE = `s.status='due' AND s.commission > 0
        AND NOT EXISTS (SELECT 1 FROM india_orders i WHERE s.source='order' AND i.order_ref=s.reference AND i.status IN ('cancelled','refunded'))
        AND (s.order_id IS NULL OR EXISTS (SELECT 1 FROM orders o WHERE o.id=s.order_id AND o.status IN ('paid','fulfilment_pending','forwarded','shipped','delivered')))`;
const IST_TODAY = `(now() AT TIME ZONE 'Asia/Kolkata')::date`;
/** Visits per day (IST) for the last 30 days, newest first; days without visits are left out. */
const visitDays = async (db: pg.Pool, id: string) => (await db.query(`SELECT to_char(day,'YYYY-MM-DD') AS day, visits, qualified FROM affiliate_visits_daily WHERE affiliate_id=$1 AND day > ${IST_TODAY} - 30 ORDER BY 1 DESC`, [id])).rows;
/** A public web address on someone else's site: where an affiliate published. */
const isPublicPost = (s: string) => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) && !u.username && !u.password && /\.[a-z]{2,}$/i.test(u.hostname) && !/(^|\.)buysense\.online$/i.test(u.hostname); } catch { return false; } };
type AReq = { user: SessionUser; ip?: string };

@Controller()
export class AffiliateController {
  constructor(@InjectPool() private db: pg.Pool) {}

  @Post('affiliates') @HttpCode(201) @Throttle(FORM_LIMIT)
  async signUp(@Body() body: unknown) {
    const p = z.object({
      name: z.string().trim().min(2).max(120).regex(/^[^<>\[\]|*\r\n]+$/).refine((s) => !/https?:|www\./i.test(s)), // the name goes into an email
      email: z.string().trim().toLowerCase().email().max(254), country: z.string().trim().toUpperCase().refine(isServedCountry).optional(),
      channel: z.string().trim().max(300).optional(), acceptTerms: z.literal(true), termsVersion: z.literal(AFFILIATE_TERMS.version),
      hp: z.string().max(0).optional(), // honeypot
    }).safeParse(body);
    if (p.error?.issues.some((i) => i.path[0] === 'country')) throw new BadRequestException('Please choose your country from the list, or leave it empty.');
    if (!p.success) throw new BadRequestException('Please give your name and a valid email, and accept the affiliate terms.');
    const d = p.data;
    const j = await joinAffiliate(this.db, d);
    if (j?.created) return { ok: true, code: j.row.code, token: j.row.stats_token, emailed: await sendWelcome(this.db, j.row) };
    if (j) { // never show the code to whoever types someone's email; send it to the mailbox instead
      if (j.row.status === 'active') await sendWelcome(this.db, j.row);
      return { ok: true, alreadyRegistered: true };
    }
    throw new BadRequestException('We could not create your code. Please try again.');
  }

  /** In-stock items we sell ourselves, with the estimated commission on one unit. `earn` is private: only `me` may send it. */
  private async ownItems(country: string, share?: number) {
    const rows = (await this.db.query(`SELECT DISTINCT ON (p.id) p.slug, p.title, o.price::float price, trim(o.currency_code) currency, o.cost_breakdown
        FROM products p JOIN offers o ON o.product_id=p.id JOIN countries c ON c.code=o.country_code
       WHERE p.status='active' AND p.merged_into IS NULL AND NOT p.is_synthetic AND NOT o.is_synthetic AND c.direct_sales_enabled AND o.country_code=$1
         AND o.model IN ('dropship','print_on_demand','digital') AND o.status='active' AND o.availability='in_stock' AND o.price > 0 AND o.cost_breakdown IS NOT NULL
       ORDER BY p.id, o.price LIMIT 2000`, [country])).rows;
    return rows.map((r) => ({ slug: r.slug, title: r.title, price: r.price, currency: r.currency,
      earn: marginCommission(r.price, unitCost(r.cost_breakdown, r.price), CURRENCY_MINOR_UNITS[r.currency] ?? 2, share) }))
      .filter((r) => r.earn != null && r.earn > 0).sort((a, b) => a.title.localeCompare(b.title));
  }

  /** What an affiliate can promote. Public, so it never says what an item earns (owner 24 Dec 2026). */
  @Get('affiliates/products')
  async products(@Query('country') countryQ?: string) {
    const country = /^[A-Z]{2}$/.test(countryQ ?? '') ? countryQ! : 'US';
    const joined = Number((await this.db.query(`SELECT count(*) n FROM affiliate_accounts`)).rows[0].n);
    return { country, firstPlacesOpen: joined < AFFILIATE_FOUNDING_SEATS && (await foundingRates(this.db)) != null, products: (await this.ownItems(country)).map(({ earn: _private, ...p }) => p) };
  }

  /** Counts one visit from an affiliate link: a daily number per code, nothing about the visitor. Known bots and scripts are not counted. */
  @Post('affiliates/visit') @HttpCode(204)
  async visit(@Body() body: unknown, @Req() req: Request) {
    const ua = String(req.get('user-agent') ?? '');
    if (!ua || BOT.test(ua)) return;
    const a = await activeAffiliate(this.db, (body as { code?: unknown } | null)?.code);
    if (!a) return;
    if ((body as { real?: unknown }).real === true) { // a person used the page: never the affiliate, never us, and never more than the clicks
      if ((await loadSession(this.db, req))?.isAdmin || (await loadBuyer(this.db, req))?.email.toLowerCase() === a.email.toLowerCase()) return;
      await this.db.query(`UPDATE affiliate_visits_daily SET qualified=qualified+1 WHERE affiliate_id=$1 AND day=${IST_TODAY} AND qualified < visits`, [a.id]);
      return;
    }
    await this.db.query(`INSERT INTO affiliate_visits_daily (affiliate_id, day, visits) VALUES ($1,${IST_TODAY},1) ON CONFLICT (affiliate_id, day) DO UPDATE SET visits=affiliate_visits_daily.visits+1`, [a.id]);
  }

  /** The affiliate's private results page, with their rates and what each item earns. No customer details. */
  @Post('affiliates/me') @HttpCode(200)
  async me(@Body() body: unknown) {
    const t = String((body as { token?: unknown } | null)?.token ?? '');
    const a = TOKEN.test(t) ? (await this.db.query(`SELECT id, name, code, status, trim(country_code) country, created_at FROM affiliate_accounts WHERE stats_token=$1`, [t])).rows[0] : null;
    if (!a) throw new NotFoundException('This page link is not valid. Enter your email on the affiliate page and we will send it again.');
    return this.view(a);
  }

  /** The same results for someone signed in: their site account and affiliate account share a verified email. */
  @Get('affiliates/mine')
  async mine(@Req() req: Request) {
    const u = await this.signedIn(req);
    const a = (await this.db.query(`SELECT id, name, code, status, trim(country_code) country, created_at FROM affiliate_accounts WHERE email=$1`, [u.email])).rows[0];
    return a ? { isAffiliate: true, email: u.email, ...(await this.view(a)) } : { isAffiliate: false, email: u.email };
  }

  /** Someone already signed in joins with one click: name, country and email come from the account. */
  @Post('affiliates/mine') @HttpCode(200) @Throttle(FORM_LIMIT)
  async joinSignedIn(@Body() body: unknown, @Req() req: Request) {
    const u = await this.signedIn(req);
    const p = z.object({ channel: z.string().trim().max(300).optional(), acceptTerms: z.literal(true), termsVersion: z.literal(AFFILIATE_TERMS.version) }).safeParse(body);
    if (!p.success) throw new BadRequestException('Please accept the affiliate terms.');
    const r = (await this.db.query(`SELECT display_name, trim(country_code) country FROM users WHERE id=$1`, [u.id])).rows[0];
    const j = await joinAffiliate(this.db, { name: plainName(r?.display_name ?? ''), email: u.email, country: r?.country, channel: p.data.channel });
    if (!j) throw new BadRequestException('We could not create your code. Please try again.');
    if (j.created) await sendWelcome(this.db, j.row);
    return this.mine(req);
  }

  /** What the affiliate did: copied a link (kept once) or published a post. Only with their private key or signed in. */
  @Post('affiliates/progress') @HttpCode(200) @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async progress(@Body() body: unknown, @Req() req: Request) {
    const p = z.object({ token: z.string().regex(TOKEN).optional(), copied: z.literal(true).optional(), postUrl: z.string().trim().max(500).refine(isPublicPost).optional() }).safeParse(body);
    if (!p.success || (!p.data.copied && !p.data.postUrl)) throw new BadRequestException('Please paste the full public link of your post, starting with https://');
    const d = p.data; const who = d.token ? 'stats_token' : 'email'; const key = d.token ?? (await this.signedIn(req)).email;
    const a = (await this.db.query(`SELECT id FROM affiliate_accounts WHERE ${who}=$1 AND status='active'`, [key])).rows[0];
    if (!a) throw new NotFoundException('This affiliate account is not active.');
    if (d.copied) await this.db.query(`UPDATE affiliate_accounts SET link_copied_at=now() WHERE id=$1 AND link_copied_at IS NULL`, [a.id]);
    if (d.postUrl) { // it can be corrected until someone here has seen it
      const r = await this.db.query(`UPDATE affiliate_accounts SET first_post_url=$2, first_post_at=now() WHERE id=$1 AND first_post_checked_at IS NULL`, [a.id, d.postUrl]);
      if (!r.rowCount) throw new BadRequestException('Your first post is already confirmed. Nothing more is needed.');
    }
    return { ok: true };
  }

  private async signedIn(req: Request) {
    const u = await loadBuyer(this.db, req);
    if (!u) throw new UnauthorizedException('Please sign in.');
    return u;
  }

  private async view(a: { id: string; name: string; code: string; status: string; country: string | null; created_at: string }) {
    const { visits, real } = (await this.db.query(`SELECT coalesce(sum(visits),0)::int visits, coalesce(sum(qualified),0)::int AS real FROM affiliate_visits_daily WHERE affiliate_id=$1`, [a.id])).rows[0];
    const g = (await this.db.query(`SELECT link_copied_at, first_post_url, first_post_checked_at FROM affiliate_accounts WHERE id=$1`, [a.id])).rows[0];
    const sales = (await this.db.query(`SELECT item, sale_amount::float sale, commission::float commission, trim(currency_code) currency, status, received_at, paid_at, payout_reference, ${DUE_ON} due_on
        FROM affiliate_sales WHERE affiliate_id=$1 ORDER BY received_at DESC LIMIT 200`, [a.id])).rows;
    const totals = (await this.db.query(`SELECT trim(currency_code) currency, status, count(*)::int sales, coalesce(sum(sale_amount),0)::float sale, coalesce(sum(commission),0)::float commission
        FROM affiliate_sales WHERE affiliate_id=$1 AND status<>'void' GROUP BY 1,2 ORDER BY 1,2`, [a.id])).rows;
    const f = await foundingState(this.db, a.id); const share = f?.active ? f.rates.share : undefined;
    let country = a.country ?? 'US'; let products = await this.ownItems(country, share);
    if (!products.length && country !== 'US') { country = 'US'; products = await this.ownItems(country, share); }
    const powder = await powderRates(this.db);
    return { name: a.name, code: a.code, status: a.status, joined: a.created_at, visits, progress: { copiedAt: g.link_copied_at, postUrl: g.first_post_url, postChecked: g.first_post_checked_at != null, realVisitors: real }, visitDays: await visitDays(this.db, a.id), sales, totals,
      rates: rateLines(powder), studioRate: f?.active ? f.rates.plants : AFFILIATE_STUDIO_RATE, powderRates: powder, country, products,
      better: f && (f.active || !f.startedOn) ? { lines: foundingRateLines(f.rates), active: f.active, endsOn: f.endsOn } : null };
  }
}

@Controller('admin/affiliates')
@UseGuards(AdminGuard)
export class AffiliateAdminController {
  constructor(@InjectPool() private db: pg.Pool) {}

  /** Totals, the money per currency, open sales, and one page of affiliates (search by name, email, code or channel). */
  @Get()
  async overview(@Query('q') qRaw?: string, @Query('page') pageRaw?: string) {
    const q = String(qRaw ?? '').trim().slice(0, 100); const page = Math.min(1000, Math.max(1, Number.parseInt(String(pageRaw ?? '1'), 10) || 1));
    const counts = (await this.db.query(`SELECT count(*)::int total, count(*) FILTER (WHERE created_at > now() - interval '24 hours')::int last_24h,
        count(*) FILTER (WHERE status='suspended')::int suspended, (SELECT count(DISTINCT affiliate_id)::int FROM affiliate_visits_daily) with_visits,
        (SELECT coalesce(sum(visits),0)::int FROM affiliate_visits_daily) visits,
        (SELECT coalesce(sum(visits),0)::int FROM affiliate_visits_daily WHERE day = ${IST_TODAY}) visits_today FROM affiliate_accounts`)).rows[0];
    // The stages, each counted on its own: someone can have a sale without ever telling us about a post.
    const stages = (await this.db.query(`SELECT count(*)::int joined, count(link_copied_at)::int copied, count(first_post_url)::int posted, count(first_post_checked_at)::int post_checked,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM affiliate_visits_daily v WHERE v.affiliate_id=a.id AND v.qualified > 0))::int real_visitor,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM affiliate_sales s WHERE s.affiliate_id=a.id AND s.status<>'void'))::int sale FROM affiliate_accounts a WHERE status<>'removed'`)).rows[0];
    const byDay = (await this.db.query(`SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS day, count(*)::int joined FROM affiliate_accounts GROUP BY 1 ORDER BY 1 DESC LIMIT 14`)).rows;
    const money = (await this.db.query(`SELECT trim(currency_code) currency, status, count(*)::int sales, coalesce(sum(sale_amount),0)::float sale, coalesce(sum(commission),0)::float commission FROM affiliate_sales WHERE status<>'void' GROUP BY 1,2 ORDER BY 1,2`)).rows;
    const accounts = (await this.db.query(`SELECT a.id, a.code, a.name, a.email, a.country_code, a.channel, a.status, a.created_at, a.link_copied_at, a.first_post_url, a.first_post_checked_at, coalesce(v.qualified,0)::int real_visitors, coalesce(v.visits,0)::int visits, coalesce(v.visits_7d,0)::int visits_7d,
        EXISTS (SELECT 1 FROM users u WHERE u.email=a.email AND u.deleted_at IS NULL AND NOT u.is_admin) has_login,
        to_char(v.last_visit,'YYYY-MM-DD') last_visit, coalesce(s.sales,0)::int sales, coalesce(m.money,'[]') money, count(*) OVER ()::int matching
      FROM affiliate_accounts a
      LEFT JOIN (SELECT affiliate_id, sum(visits) visits, sum(qualified) qualified, sum(visits) FILTER (WHERE day > ${IST_TODAY} - 7) visits_7d, max(day) last_visit FROM affiliate_visits_daily GROUP BY 1) v ON v.affiliate_id=a.id
      LEFT JOIN (SELECT affiliate_id, count(*) sales FROM affiliate_sales WHERE status<>'void' GROUP BY 1) s ON s.affiliate_id=a.id
      LEFT JOIN (SELECT affiliate_id, json_agg(json_build_object('currency',c,'waiting',w,'due',d,'paid',p) ORDER BY c) money FROM (SELECT affiliate_id, trim(currency_code) c,
          coalesce(sum(commission) FILTER (WHERE status='waiting'),0)::float w, coalesce(sum(commission) FILTER (WHERE status='due'),0)::float d, coalesce(sum(commission) FILTER (WHERE status='paid'),0)::float p
          FROM affiliate_sales WHERE status<>'void' GROUP BY 1,2) x GROUP BY 1) m ON m.affiliate_id=a.id
      WHERE $1='' OR strpos(lower(concat_ws(' ', a.name, a.email, a.code, a.channel)), lower($1)) > 0
      ORDER BY coalesce(s.sales,0) DESC, coalesce(v.visits,0) DESC, a.created_at DESC, a.id LIMIT ${PAGE} OFFSET $2`, [q, (page - 1) * PAGE])).rows;
    const sales = (await this.db.query(`SELECT s.id, s.source, s.order_id, s.reference, s.item, s.sale_amount::float sale, s.commission::float commission, trim(s.currency_code) currency,
        s.received_at, s.${DUE_ON} due_on, s.status, s.note, s.payout_reference, s.paid_at, a.code, a.name, a.email
      FROM affiliate_sales s JOIN affiliate_accounts a ON a.id=s.affiliate_id ORDER BY (s.status='due') DESC, (s.status='waiting') DESC, s.received_at DESC LIMIT 200`)).rows;
    // What to pay now, one line per affiliate and currency (every affiliate, not only this page), and what was paid before.
    const toPay = (await this.db.query(`SELECT a.id, a.name, a.email, a.code, trim(s.currency_code) currency, count(*)::int sales, sum(s.commission)::float amount
      FROM affiliate_sales s JOIN affiliate_accounts a ON a.id=s.affiliate_id WHERE ${PAYABLE} GROUP BY a.id, s.currency_code ORDER BY sum(s.commission) DESC LIMIT 200`)).rows;
    const payouts = (await this.db.query(`SELECT a.name, a.email, a.code, trim(s.currency_code) currency, s.payout_reference reference, count(*)::int sales, sum(s.commission)::float amount, max(s.paid_at) paid_at
      FROM affiliate_sales s JOIN affiliate_accounts a ON a.id=s.affiliate_id WHERE s.status='paid' GROUP BY a.id, s.currency_code, s.payout_reference ORDER BY max(s.paid_at) DESC LIMIT 200`)).rows;
    const powder = await powderRates(this.db);
    return { toPay, payouts, counts, stages, byDay, money, accounts: accounts.map(({ matching: _m, ...a }) => a), matching: accounts[0]?.matching ?? 0, page, pageSize: PAGE, sales, rates: rateLines(powder), powderRates: powder, foundingRates: await foundingRates(this.db) };
  }

  /** One affiliate in full: details, visits per day, and every sale and payout. */
  @Get(':id')
  async one(@Param('id') id: string) {
    const a = Uuid.safeParse(id).success ? (await this.db.query(`SELECT id, code, name, email, country_code, channel, status, status_note, terms_version, terms_accepted_at, last_emailed_at, created_at, link_copied_at, first_post_url, first_post_at, first_post_checked_at FROM affiliate_accounts WHERE id=$1`, [id])).rows[0] : null;
    if (!a) throw new NotFoundException();
    const sales = (await this.db.query(`SELECT source, reference, order_id, item, sale_amount::float sale, commission::float commission, trim(currency_code) currency, status, note, received_at, ${DUE_ON} due_on, payout_reference, paid_at
        FROM affiliate_sales WHERE affiliate_id=$1 ORDER BY received_at DESC LIMIT 500`, [id])).rows;
    return { ...a, visitDays: await visitDays(this.db, id), sales, founding: await foundingState(this.db, id) };
  }

  /** The owner's powder rates in percent. They apply to sales recorded from now on; recorded sales keep their amount. */
  @Post('powder-rates') @HttpCode(200)
  async setPowderRates(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ jar: z.number().min(0).max(30), bulk: z.number().min(0).max(30) }).safeParse(body);
    if (!p.success) throw new BadRequestException('Give both rates in percent, from 0 to 30.');
    const v: AffiliatePowderRates = { jar: Math.round(p.data.jar * 100) / 10_000, bulk: Math.round(p.data.bulk * 100) / 10_000 };
    await this.db.query(`INSERT INTO system_settings (key, value, updated_by) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now(), updated_by=EXCLUDED.updated_by`, [AFFILIATE_POWDER_KEY, JSON.stringify(v), req.user.id]);
    await audit(this.db, req.user.id, 'affiliate_powder_rates_set', 'system_setting', AFFILIATE_POWDER_KEY, v, req.ip);
    return { ok: true };
  }

  /** The owner's better terms for the first to join, in percent. Never more than we keep: under all of our margin, and at most 9% of a plant's price. */
  @Post('founding-rates') @HttpCode(200)
  async setFoundingRates(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ share: z.number().min(50).max(90), plants: z.number().min(5).max(9) }).safeParse(body);
    if (!p.success) throw new BadRequestException('Give both rates in percent: margin from 50 to 90, plants from 5 to 9.');
    const v: AffiliateFoundingRates = { share: Math.round(p.data.share * 100) / 10_000, plants: Math.round(p.data.plants * 100) / 10_000 };
    await this.db.query(`INSERT INTO system_settings (key, value, updated_by) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now(), updated_by=EXCLUDED.updated_by`, [AFFILIATE_FOUNDING_KEY, JSON.stringify(v), req.user.id]);
    await audit(this.db, req.user.id, 'affiliate_founding_rates_set', 'system_setting', AFFILIATE_FOUNDING_KEY, v, req.ip);
    return { ok: true };
  }

  /** An order taken on WhatsApp, recorded only after the customer paid: a flat share of the item price (studio, powder jar or bulk powder). */
  @Post('sales') @HttpCode(201)
  async recordSale(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ code: z.string().trim().max(20), item: z.string().trim().min(2).max(300), amount: z.number().positive().max(10_000_000),
      currency: z.enum(['INR', 'USD']).default('INR'), kind: z.enum(['studio', 'jar', 'bulk']).default('studio'), abroad: z.boolean().default(false), reference: z.string().trim().min(4).max(120), receivedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).safeParse(body);
    if (!p.success) throw new BadRequestException('Give the affiliate code, item, item price paid, payment reference and the date you received the money.');
    const d = p.data; const received = new Date(`${d.receivedOn}T00:00:00+05:30`);
    if (Number.isNaN(received.getTime()) || received.getTime() > Date.now()) throw new BadRequestException('The payment date must be today or earlier: record a sale only after the money has arrived.');
    const a = await activeAffiliate(this.db, d.code);
    if (!a) throw new BadRequestException('That affiliate code was not found or is suspended.');
    const f = d.kind === 'studio' && !d.abroad && d.currency === 'INR' ? await foundingState(this.db, a.id, received) : null; // better plant terms: India only
    const commission = d.kind === 'studio' ? studioCommission(d.amount, 2, f?.active ? f.rates.plants : undefined) : powderCommission(d.amount, (await powderRates(this.db))?.[d.kind]);
    const r = (await this.db.query(`INSERT INTO affiliate_sales (affiliate_id, source, reference, item, sale_amount, commission, currency_code, received_at)
        VALUES ($1,'whatsapp',$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id`, [a.id, d.reference, d.item, d.amount, commission, d.currency, received])).rows[0];
    if (!r) throw new BadRequestException('A sale with this payment reference is already recorded.');
    await audit(this.db, req.user.id, 'affiliate_sale_recorded', 'affiliate_sale', r.id, { code: a.code, kind: d.kind, abroad: d.abroad, betterTerms: !!f?.active, amount: d.amount, commission, currency: d.currency, reference: d.reference }, req.ip);
    return { ok: true, id: r.id, commission };
  }

  /** Sets a commission by hand, only where our cost was unknown. */
  @Post('sales/:id/amount') @HttpCode(200)
  async setAmount(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ amount: z.number().min(0).max(1_000_000) }).safeParse(body);
    if (!Uuid.safeParse(id).success || !p.success) throw new BadRequestException('Give the commission amount.');
    const r = await this.db.query(`UPDATE affiliate_sales SET commission=$2, note='Commission set by hand' WHERE id=$1 AND commission IS NULL AND status IN ('waiting','due') AND $2::numeric <= sale_amount RETURNING id`, [id, p.data.amount]);
    if (!r.rowCount) throw new BadRequestException('Only an empty commission can be set, and never above the sale amount.');
    await audit(this.db, req.user.id, 'affiliate_commission_set', 'affiliate_sale', id, p.data, req.ip);
    return { ok: true };
  }

  /** The owner has paid the affiliate outside the site. Refused before the 30-day wait is over, or if the order was refunded since. */
  @Post('sales/:id/paid') @HttpCode(200)
  async paid(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ reference: z.string().trim().min(4).max(120) }).safeParse(body);
    if (!Uuid.safeParse(id).success || !p.success) throw new BadRequestException('Give the reference of the payment you made.');
    const r = await this.db.query(`UPDATE affiliate_sales s SET status='paid', payout_reference=$2, paid_at=now() WHERE s.id=$1 AND ${PAYABLE} RETURNING id`, [id, p.data.reference]);
    if (!r.rowCount) throw new BadRequestException('Only a due commission on a paid, unrefunded order can be marked paid.');
    await audit(this.db, req.user.id, 'affiliate_commission_paid', 'affiliate_sale', id, p.data, req.ip);
    return { ok: true };
  }

  /** The owner (or whoever runs Admin) opened the affiliate's first post: it is live, or the link does not work and is cleared. */
  @Post(':id/first-post') @HttpCode(200)
  async firstPost(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ url: z.string().max(500), live: z.boolean() }).safeParse(body);
    if (!Uuid.safeParse(id).success || !p.success) throw new BadRequestException();
    const r = await this.db.query(p.data.live ? `UPDATE affiliate_accounts SET first_post_checked_at=now() WHERE id=$1 AND first_post_url=$2 AND first_post_checked_at IS NULL`
      : `UPDATE affiliate_accounts SET first_post_url=NULL, first_post_at=NULL WHERE id=$1 AND first_post_url=$2 AND first_post_checked_at IS NULL`, [id, p.data.url]);
    if (!r.rowCount) throw new BadRequestException('This post link changed or was already checked. Open the affiliate again.');
    await audit(this.db, req.user.id, 'affiliate_first_post_checked', 'affiliate_account', id, p.data, req.ip);
    return { ok: true };
  }

  /** One payment that covers everything due to an affiliate in one currency. The amount must match what is due at this moment. */
  @Post(':id/payout') @HttpCode(200)
  async payout(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ currency: z.string().regex(/^[A-Z]{3}$/), amount: z.number().positive(), reference: z.string().trim().min(4).max(120) }).safeParse(body);
    if (!Uuid.safeParse(id).success || !p.success) throw new BadRequestException('Give the reference of the payment you made.');
    const d = p.data; const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const rows = (await c.query(`UPDATE affiliate_sales s SET status='paid', payout_reference=$3, paid_at=now() WHERE s.affiliate_id=$1 AND s.currency_code=$2 AND ${PAYABLE} RETURNING s.commission::text commission`, [id, d.currency, d.reference])).rows;
      const cents = rows.reduce((n, r) => n + Math.round(Number(r.commission) * 100), 0);
      if (!rows.length || cents !== Math.round(d.amount * 100)) throw new BadRequestException('The amount due has changed. Reload the page and check it before you mark it paid.');
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    await audit(this.db, req.user.id, 'affiliate_payout_recorded', 'affiliate_account', id, d, req.ip);
    return { ok: true };
  }

  @Post('sales/:id/void') @HttpCode(200)
  async void(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ note: z.string().trim().min(5).max(500) }).safeParse(body);
    if (!Uuid.safeParse(id).success || !p.success) throw new BadRequestException('Write why (e.g. customer refunded).');
    const r = await this.db.query(`UPDATE affiliate_sales SET status='void', note=$2 WHERE id=$1 AND status IN ('waiting','due') RETURNING id`, [id, p.data.note]);
    if (!r.rowCount) throw new BadRequestException('Only an unpaid commission can be cancelled.');
    await audit(this.db, req.user.id, 'affiliate_sale_void', 'affiliate_sale', id, p.data, req.ip);
    return { ok: true };
  }

  @Post(':id/:decision') @HttpCode(200)
  async decide(@Param('id') id: string, @Param('decision') decision: string, @Body() body: unknown, @Req() req: AReq) {
    // Owner 24 Dec 2026: suspend (pause) and activate, or remove for good. A removed affiliate's link stops counting and earning
    // at once; sales and commission already recorded stay, and what is due can still be paid. Removing is final.
    const status = ({ suspend: 'suspended', activate: 'active', remove: 'removed' } as Record<string, string>)[decision];
    const p = z.object({ note: z.string().trim().max(500).optional() }).safeParse(body ?? {});
    if (!Uuid.safeParse(id).success || !status || !p.success) throw new BadRequestException();
    if (decision === 'remove' && (p.data.note ?? '').length < 5) throw new BadRequestException('Write why this affiliate is removed (at least 5 characters).');
    const cur = (await this.db.query(`SELECT status FROM affiliate_accounts WHERE id=$1`, [id])).rows[0];
    if (!cur) throw new NotFoundException();
    if (cur.status === 'removed') throw new BadRequestException('This affiliate was removed. Removing is final.');
    const r = await this.db.query(`UPDATE affiliate_accounts SET status=$2, status_note=coalesce($3, status_note) WHERE id=$1 RETURNING id`, [id, status, p.data.note ?? null]);
    if (!r.rowCount) throw new NotFoundException();
    await audit(this.db, req.user.id, `affiliate_${decision}`, 'affiliate_account', id, p.data, req.ip);
    return { ok: true, status };
  }
}
