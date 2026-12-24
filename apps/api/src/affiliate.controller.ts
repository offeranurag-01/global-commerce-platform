/**
 * BuySense's own affiliate programme (owner 24 Dec 2026). Free sign-up gives a code and links at once. Only items BuySense sells
 * itself earn. Code here records sales and amounts; it never pays: the owner pays by hand and then marks the commission paid.
 */
import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, UseGuards, BadRequestException, NotFoundException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { activeAffiliate, newCode, sendMail, smtpConfig } from '@gacp/db';
import { AFFILIATE_RATES, AFFILIATE_STUDIO_RATE, AFFILIATE_TERMS, affiliateLink, CURRENCY_MINOR_UNITS, isCountryCode, marginCommission, studioCommission } from '@gacp/core';
import { InjectPool } from './db.js';
import { AdminGuard, audit, type SessionUser } from './auth.js';
import { unitCost } from './checkout.controller.js';

const FORM_LIMIT = { default: { limit: 10, ttl: 60_000 } }; // mobile networks share one address between many people
const site = () => (process.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '');
const brand = () => process.env.BRAND_NAME ?? 'BuySense';
const Uuid = z.string().uuid();
const PAGE = 50;
const TOKEN = /^[a-f0-9]{48}$/;
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|curl|wget|python|axios|node-fetch|undici/i;
const IST_TODAY = `(now() AT TIME ZONE 'Asia/Kolkata')::date`;
/** Visits per day (IST) for the last 30 days, newest first; days without visits are left out. */
const visitDays = async (db: pg.Pool, id: string) => (await db.query(`SELECT to_char(day,'YYYY-MM-DD') AS day, visits FROM affiliate_visits_daily WHERE affiliate_id=$1 AND day > ${IST_TODAY} - 30 ORDER BY 1 DESC`, [id])).rows;
type AReq = { user: SessionUser; ip?: string };

@Controller()
export class AffiliateController {
  constructor(@InjectPool() private db: pg.Pool) {}

  /** The welcome email with the code and the private results page. At most one an hour per person and 200 an hour in all. */
  private async sendWelcome(a: { id: string; name: string; email: string; code: string; stats_token: string }): Promise<boolean> {
    if (!smtpConfig(process.env)) return false;
    const n = Number((await this.db.query(`SELECT count(*) n FROM email_log WHERE kind='affiliate_notice' AND status='sent' AND sent_at > now() - interval '1 hour'`)).rows[0].n);
    if (n >= Number(process.env.AFFILIATE_EMAILS_PER_HOUR ?? 200)) return false;
    const claim = await this.db.query(`UPDATE affiliate_accounts SET last_emailed_at=now() WHERE id=$1 AND (last_emailed_at IS NULL OR last_emailed_at < now() - interval '1 hour')`, [a.id]);
    if (!claim.rowCount) return false;
    const r = await sendMail(this.db, process.env, { kind: 'affiliate_notice', to: a.email, relatedId: a.id, subject: `Your ${brand()} affiliate link and code ${a.code}`,
      text: `Hello ${a.name},\n\nWelcome to the **${brand()} affiliate programme**.\n\n**Your code: ${a.code}**\n**Your link:** ${affiliateLink(site(), '/', a.code)}\n\n**What you earn**\n${AFFILIATE_RATES.map((r) => `- ${r}`).join('\n')}\n- Products sold by other stores, such as Amazon, do not earn.\n\n**Please remember**\n- Say next to your link that it is an affiliate link or an ad.\n- A commission becomes due 30 days after the customer's payment, if the order was not refunded.\n\n[[See your links and results|${site()}/affiliates/me#t=${a.stats_token}]]\n\nKeep that page private. If you did not ask to join, ignore this email or reply and we will remove you.\n\n--\n${brand()} · info@buysense.online\nTerms: ${site()}/affiliates#terms` }).catch(() => null);
    if (r?.status !== 'sent') await this.db.query(`UPDATE affiliate_accounts SET last_emailed_at=NULL WHERE id=$1`, [a.id]);
    return r?.status === 'sent';
  }

  @Post('affiliates') @HttpCode(201) @Throttle(FORM_LIMIT)
  async signUp(@Body() body: unknown) {
    const p = z.object({
      name: z.string().trim().min(2).max(120).regex(/^[^<>\[\]|*\r\n]+$/).refine((s) => !/https?:|www\./i.test(s)), // the name goes into an email
      email: z.string().trim().toLowerCase().email().max(254), country: z.string().trim().toUpperCase().refine(isCountryCode).optional(),
      channel: z.string().trim().max(300).optional(), acceptTerms: z.literal(true), termsVersion: z.literal(AFFILIATE_TERMS.version),
      hp: z.string().max(0).optional(), // honeypot
    }).safeParse(body);
    if (!p.success) throw new BadRequestException('Please give your name and a valid email, and accept the affiliate terms.');
    const d = p.data;
    for (let i = 0; i < 5; i++) {
      const row = (await this.db.query(`INSERT INTO affiliate_accounts (code, stats_token, name, email, country_code, channel, terms_version)
        VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id, name, email, code, stats_token`,
        [newCode(8), randomBytes(24).toString('hex'), d.name, d.email, d.country ?? null, d.channel || null, AFFILIATE_TERMS.version])).rows[0];
      if (row) return { ok: true, code: row.code, token: row.stats_token, emailed: await this.sendWelcome(row) };
      const old = (await this.db.query(`SELECT id, name, email, code, stats_token, status FROM affiliate_accounts WHERE email=$1`, [d.email])).rows[0];
      if (old) { // never show the code to whoever types someone's email; send it to the mailbox instead
        if (old.status === 'active') await this.sendWelcome(old);
        return { ok: true, alreadyRegistered: true };
      }
    }
    throw new BadRequestException('We could not create your code. Please try again.');
  }

  /** In-stock items we sell ourselves, with the estimated commission on one unit. `earn` is private: only `me` may send it. */
  private async ownItems(country: string) {
    const rows = (await this.db.query(`SELECT DISTINCT ON (p.id) p.slug, p.title, o.price::float price, trim(o.currency_code) currency, o.cost_breakdown
        FROM products p JOIN offers o ON o.product_id=p.id JOIN countries c ON c.code=o.country_code
       WHERE p.status='active' AND p.merged_into IS NULL AND NOT p.is_synthetic AND NOT o.is_synthetic AND c.direct_sales_enabled AND o.country_code=$1
         AND o.model IN ('dropship','print_on_demand','digital') AND o.status='active' AND o.availability='in_stock' AND o.price > 0 AND o.cost_breakdown IS NOT NULL
       ORDER BY p.id, o.price LIMIT 2000`, [country])).rows;
    return rows.map((r) => ({ slug: r.slug, title: r.title, price: r.price, currency: r.currency,
      earn: marginCommission(r.price, unitCost(r.cost_breakdown, r.price), CURRENCY_MINOR_UNITS[r.currency] ?? 2) }))
      .filter((r) => r.earn != null && r.earn > 0).sort((a, b) => a.title.localeCompare(b.title));
  }

  /** What an affiliate can promote. Public, so it never says what an item earns (owner 24 Dec 2026). */
  @Get('affiliates/products')
  async products(@Query('country') countryQ?: string) {
    const country = /^[A-Z]{2}$/.test(countryQ ?? '') ? countryQ! : 'US';
    return { country, products: (await this.ownItems(country)).map(({ earn: _private, ...p }) => p) };
  }

  /** Counts one visit from an affiliate link: a daily number per code, nothing about the visitor. Known bots and scripts are not counted. */
  @Post('affiliates/visit') @HttpCode(204)
  async visit(@Body() body: unknown, @Req() req: Request) {
    const ua = String(req.get('user-agent') ?? '');
    if (!ua || BOT.test(ua)) return;
    const a = await activeAffiliate(this.db, (body as { code?: unknown } | null)?.code);
    if (a) await this.db.query(`INSERT INTO affiliate_visits_daily (affiliate_id, day, visits) VALUES ($1,${IST_TODAY},1) ON CONFLICT (affiliate_id, day) DO UPDATE SET visits=affiliate_visits_daily.visits+1`, [a.id]);
  }

  /** The affiliate's private results page, with their rates and what each item earns. No customer details. */
  @Post('affiliates/me') @HttpCode(200)
  async me(@Body() body: unknown) {
    const t = String((body as { token?: unknown } | null)?.token ?? '');
    const a = TOKEN.test(t) ? (await this.db.query(`SELECT id, name, code, status, trim(country_code) country, created_at FROM affiliate_accounts WHERE stats_token=$1`, [t])).rows[0] : null;
    if (!a) throw new NotFoundException('This page link is not valid. Enter your email on the affiliate page and we will send it again.');
    const visits = Number((await this.db.query(`SELECT coalesce(sum(visits),0) n FROM affiliate_visits_daily WHERE affiliate_id=$1`, [a.id])).rows[0].n);
    const sales = (await this.db.query(`SELECT item, sale_amount::float sale, commission::float commission, trim(currency_code) currency, status, received_at, paid_at
        FROM affiliate_sales WHERE affiliate_id=$1 ORDER BY received_at DESC LIMIT 200`, [a.id])).rows;
    const totals = (await this.db.query(`SELECT trim(currency_code) currency, status, count(*)::int sales, coalesce(sum(commission),0)::float commission
        FROM affiliate_sales WHERE affiliate_id=$1 AND status<>'void' GROUP BY 1,2 ORDER BY 1,2`, [a.id])).rows;
    let country = a.country ?? 'US'; let products = await this.ownItems(country);
    if (!products.length && country !== 'US') { country = 'US'; products = await this.ownItems(country); }
    return { name: a.name, code: a.code, status: a.status, joined: a.created_at, visits, visitDays: await visitDays(this.db, a.id), sales, totals,
      rates: AFFILIATE_RATES, studioRate: AFFILIATE_STUDIO_RATE, country, products };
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
    const byDay = (await this.db.query(`SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS day, count(*)::int joined FROM affiliate_accounts GROUP BY 1 ORDER BY 1 DESC LIMIT 14`)).rows;
    const money = (await this.db.query(`SELECT trim(currency_code) currency, status, count(*)::int sales, coalesce(sum(commission),0)::float commission FROM affiliate_sales WHERE status<>'void' GROUP BY 1,2 ORDER BY 1,2`)).rows;
    const accounts = (await this.db.query(`SELECT a.id, a.code, a.name, a.email, a.country_code, a.channel, a.status, a.created_at, coalesce(v.visits,0)::int visits, coalesce(v.visits_7d,0)::int visits_7d,
        to_char(v.last_visit,'YYYY-MM-DD') last_visit, coalesce(s.sales,0)::int sales, coalesce(m.money,'[]') money, count(*) OVER ()::int matching
      FROM affiliate_accounts a
      LEFT JOIN (SELECT affiliate_id, sum(visits) visits, sum(visits) FILTER (WHERE day > ${IST_TODAY} - 7) visits_7d, max(day) last_visit FROM affiliate_visits_daily GROUP BY 1) v ON v.affiliate_id=a.id
      LEFT JOIN (SELECT affiliate_id, count(*) sales FROM affiliate_sales WHERE status<>'void' GROUP BY 1) s ON s.affiliate_id=a.id
      LEFT JOIN (SELECT affiliate_id, json_agg(json_build_object('currency',c,'waiting',w,'due',d,'paid',p) ORDER BY c) money FROM (SELECT affiliate_id, trim(currency_code) c,
          coalesce(sum(commission) FILTER (WHERE status='waiting'),0)::float w, coalesce(sum(commission) FILTER (WHERE status='due'),0)::float d, coalesce(sum(commission) FILTER (WHERE status='paid'),0)::float p
          FROM affiliate_sales WHERE status<>'void' GROUP BY 1,2) x GROUP BY 1) m ON m.affiliate_id=a.id
      WHERE $1='' OR strpos(lower(concat_ws(' ', a.name, a.email, a.code, a.channel)), lower($1)) > 0
      ORDER BY coalesce(s.sales,0) DESC, coalesce(v.visits,0) DESC, a.created_at DESC, a.id LIMIT ${PAGE} OFFSET $2`, [q, (page - 1) * PAGE])).rows;
    const sales = (await this.db.query(`SELECT s.id, s.source, s.order_id, s.reference, s.item, s.sale_amount::float sale, s.commission::float commission, trim(s.currency_code) currency,
        s.received_at, s.status, s.note, s.payout_reference, s.paid_at, a.code, a.name, a.email
      FROM affiliate_sales s JOIN affiliate_accounts a ON a.id=s.affiliate_id ORDER BY (s.status='due') DESC, (s.status='waiting') DESC, s.received_at DESC LIMIT 200`)).rows;
    return { counts, byDay, money, accounts: accounts.map(({ matching: _m, ...a }) => a), matching: accounts[0]?.matching ?? 0, page, pageSize: PAGE, sales, rates: AFFILIATE_RATES };
  }

  /** One affiliate in full: details, visits per day, and every sale and payout. */
  @Get(':id')
  async one(@Param('id') id: string) {
    const a = Uuid.safeParse(id).success ? (await this.db.query(`SELECT id, code, name, email, country_code, channel, status, status_note, terms_version, terms_accepted_at, last_emailed_at, created_at FROM affiliate_accounts WHERE id=$1`, [id])).rows[0] : null;
    if (!a) throw new NotFoundException();
    const sales = (await this.db.query(`SELECT source, reference, order_id, item, sale_amount::float sale, commission::float commission, trim(currency_code) currency, status, note, received_at, payout_reference, paid_at
        FROM affiliate_sales WHERE affiliate_id=$1 ORDER BY received_at DESC LIMIT 500`, [id])).rows;
    return { ...a, visitDays: await visitDays(this.db, id), sales };
  }

  /** A Petite Forest Studio order taken on WhatsApp, recorded only after the customer paid: 5% of the item price. */
  @Post('sales') @HttpCode(201)
  async recordSale(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ code: z.string().trim().max(20), item: z.string().trim().min(2).max(300), amount: z.number().positive().max(10_000_000),
      currency: z.enum(['INR', 'USD']).default('INR'), reference: z.string().trim().min(4).max(120), receivedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).safeParse(body);
    if (!p.success) throw new BadRequestException('Give the affiliate code, item, item price paid, payment reference and the date you received the money.');
    const d = p.data; const received = new Date(`${d.receivedOn}T00:00:00+05:30`);
    if (Number.isNaN(received.getTime()) || received.getTime() > Date.now()) throw new BadRequestException('The payment date must be today or earlier: record a sale only after the money has arrived.');
    const a = await activeAffiliate(this.db, d.code);
    if (!a) throw new BadRequestException('That affiliate code was not found or is suspended.');
    const commission = studioCommission(d.amount);
    const r = (await this.db.query(`INSERT INTO affiliate_sales (affiliate_id, source, reference, item, sale_amount, commission, currency_code, received_at)
        VALUES ($1,'whatsapp',$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id`, [a.id, d.reference, d.item, d.amount, commission, d.currency, received])).rows[0];
    if (!r) throw new BadRequestException('A sale with this payment reference is already recorded.');
    await audit(this.db, req.user.id, 'affiliate_sale_recorded', 'affiliate_sale', r.id, { code: a.code, amount: d.amount, commission, currency: d.currency, reference: d.reference }, req.ip);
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
    const r = await this.db.query(`UPDATE affiliate_sales s SET status='paid', payout_reference=$2, paid_at=now() WHERE s.id=$1 AND s.status='due' AND s.commission > 0
        AND (s.order_id IS NULL OR EXISTS (SELECT 1 FROM orders o WHERE o.id=s.order_id AND o.status IN ('paid','fulfilment_pending','forwarded','shipped','delivered'))) RETURNING id`, [id, p.data.reference]);
    if (!r.rowCount) throw new BadRequestException('Only a due commission on a paid, unrefunded order can be marked paid.');
    await audit(this.db, req.user.id, 'affiliate_commission_paid', 'affiliate_sale', id, p.data, req.ip);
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
    const status = ({ suspend: 'suspended', activate: 'active' } as Record<string, string>)[decision];
    const p = z.object({ note: z.string().trim().max(500).optional() }).safeParse(body ?? {});
    if (!Uuid.safeParse(id).success || !status || !p.success) throw new BadRequestException();
    const r = await this.db.query(`UPDATE affiliate_accounts SET status=$2, status_note=$3 WHERE id=$1 RETURNING id`, [id, status, p.data.note ?? null]);
    if (!r.rowCount) throw new NotFoundException();
    await audit(this.db, req.user.id, `affiliate_${decision}`, 'affiliate_account', id, p.data, req.ip);
    return { ok: true, status };
  }
}
