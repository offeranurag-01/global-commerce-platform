import { Body, Controller, Get, Param, Post, Query, Req, Res, BadRequestException, NotFoundException, HttpCode } from '@nestjs/common';
import type { Request, Response } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { InjectPool } from './db.js';

const Country = z.string().regex(/^[A-Z]{2}$/);

@Controller()
export class PublicController {
  constructor(@InjectPool() private db: pg.Pool) {}

  @Get('health')
  async health() {
    await this.db.query('SELECT 1');
    return { ok: true, at: new Date().toISOString() };
  }

  /** Full-text catalogue search (S25: Postgres FTS first). Only active, non-synthetic products in production. */
  @Get('catalog/search')
  async search(@Query() q: Record<string, string>) {
    const p = z.object({
      q: z.string().max(200).default(''),
      country: Country.optional(),
      category: z.string().max(120).optional(),
      maxPrice: z.coerce.number().positive().optional(),
      model: z.enum(['affiliate', 'direct']).optional(),
      page: z.coerce.number().int().min(1).max(500).default(1),
    }).safeParse(q);
    if (!p.success) throw new BadRequestException('invalid query');
    const { q: text, country, category, maxPrice, model, page } = p.data;
    const includeSynthetic = process.env.NODE_ENV !== 'production' && process.env.SHOW_SYNTHETIC === 'true';
    const r = await this.db.query(`
      WITH best AS (
        SELECT DISTINCT ON (o.product_id) o.product_id, o.price, o.currency_code, o.model, o.price_observed_at, o.country_code
          FROM offers o WHERE o.status='active' AND ($2::char(2) IS NULL OR o.country_code=$2)
           AND ($5::text IS NULL OR ($5='affiliate' AND o.model IN ('affiliate','software_affiliate')) OR ($5='direct' AND o.model IN ('dropship','digital','print_on_demand')))
         ORDER BY o.product_id, o.price)
      SELECT p.id, p.slug, p.title, c.slug category, b.price::float, b.currency_code, b.model, b.price_observed_at,
             ts_rank(p.search_tsv, plainto_tsquery('simple', $1)) rank, count(*) OVER() total
        FROM products p JOIN best b ON b.product_id=p.id LEFT JOIN categories c ON c.id=p.category_id
       WHERE p.status='active' AND p.merged_into IS NULL AND ($6 OR NOT p.is_synthetic)
         AND ($1 = '' OR p.search_tsv @@ plainto_tsquery('simple', $1) OR p.title ILIKE '%' || $1 || '%')
         AND ($3::text IS NULL OR c.slug=$3 OR c.slug LIKE $3 || '--%')
         AND ($4::numeric IS NULL OR b.price <= $4)
       ORDER BY rank DESC, p.published_at DESC NULLS LAST
       LIMIT 24 OFFSET $7`, [text, country ?? null, category ?? null, maxPrice ?? null, model ?? null, includeSynthetic, (page - 1) * 24]);
    if (text) await this.db.query(`INSERT INTO search_history (query, country_code, results) VALUES ($1,$2,$3)`, [text.slice(0, 200), country ?? null, r.rowCount]);
    return { total: Number(r.rows[0]?.total ?? 0), page, results: r.rows.map(({ total, rank, ...x }) => x) };
  }

  @Get('catalog/products/:slug')
  async product(@Param('slug') slug: string, @Query('country') country?: string) {
    if (!/^[a-z0-9-]{1,200}$/.test(slug)) throw new BadRequestException();
    const p = (await this.db.query(`SELECT p.*, c.slug category_slug, c.name category_name, b.name brand FROM products p
      LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id WHERE p.slug=$1 AND p.status IN ('active','out_of_stock')`, [slug])).rows[0];
    if (!p) throw new NotFoundException();
    const { embedding, search_tsv, ...product } = p;
    const offers = (await this.db.query(`SELECT o.id, o.model, o.price::float, o.currency_code, o.list_price::float, o.availability, o.delivery_info,
        o.price_observed_at, o.country_code, m.name merchant, m.rating::float merchant_rating, o.source_url
        FROM offers o LEFT JOIN merchants m ON m.id=o.merchant_id
       WHERE o.product_id=$1 AND o.status='active' AND ($2::char(2) IS NULL OR o.country_code=$2) ORDER BY o.price`, [p.id, country && Country.safeParse(country).success ? country : null])).rows;
    const specs = (await this.db.query(`SELECT key, value, unit FROM product_specs WHERE product_id=$1 ORDER BY key`, [p.id])).rows;
    const images = (await this.db.query(`SELECT url, alt_text FROM product_images WHERE product_id=$1 ORDER BY sort_order`, [p.id])).rows;
    const seo = (await this.db.query(`SELECT title, description FROM seo_metadata WHERE entity_type='product' AND entity_id=$1 AND locale='en'`, [p.id])).rows[0] ?? null;
    // Related products from the Internal Linking agent (A27); only live products with a current offer.
    const related = (await this.db.query(`SELECT r.id, r.slug, r.title, c.name category, best.price::float price, best.currency_code, best.model, best.price_observed_at, l.reason
        FROM product_links l JOIN products r ON r.id=l.related_id AND r.status='active' LEFT JOIN categories c ON c.id=r.category_id
        JOIN LATERAL (SELECT price, currency_code, model, price_observed_at FROM offers WHERE product_id=r.id AND status='active' ORDER BY price LIMIT 1) best ON true
       WHERE l.product_id=$1 ORDER BY l.score DESC LIMIT 6`, [p.id])).rows;
    // Affiliate offers are shown with a redirect URL; direct offers go to cart. Never mixed (S3.I).
    return {
      product, specs, images, related, seo,
      offers: offers.map((o) => ({ ...o, action: ['affiliate', 'software_affiliate', 'lead_gen'].includes(o.model) ? { type: 'redirect', url: `/go/${o.id}` } : { type: 'add_to_cart', offerId: o.id } })),
    };
  }

  /** Products eligible for the sitemap: only those the SEO agent marked indexable (S16.5, AC22). */
  @Get('catalog/sitemap')
  async sitemap() {
    return (await this.db.query(`SELECT slug, updated_at FROM products WHERE indexable AND status='active' AND merged_into IS NULL AND NOT is_synthetic ORDER BY updated_at DESC LIMIT 50000`)).rows;
  }

  @Get('catalog/products/:slug/price-history')
  async history(@Param('slug') slug: string) {
    if (!/^[a-z0-9-]{1,200}$/.test(slug)) throw new BadRequestException();
    return (await this.db.query(`SELECT h.observed_at, h.price::float, h.currency_code, o.country_code FROM price_history h JOIN offers o ON o.id=h.offer_id
      JOIN products p ON p.id=o.product_id WHERE p.slug=$1 ORDER BY h.observed_at DESC LIMIT 500`, [slug])).rows;
  }

  /** Affiliate redirect (S3.A, AC6): logs a click with a unique sub-ID, then 302s to the approved tracked link. */
  @Get('go/:offerId')
  async go(@Param('offerId') offerId: string, @Req() req: Request, @Res() res: Response) {
    if (!z.string().uuid().safeParse(offerId).success) throw new BadRequestException();
    const o = (await this.db.query(`SELECT id, tracked_url, model, country_code FROM offers WHERE id=$1 AND status='active' AND model IN ('affiliate','software_affiliate','lead_gen')`, [offerId])).rows[0];
    if (!o || !o.tracked_url) throw new NotFoundException('offer unavailable');
    const subId = randomBytes(9).toString('base64url');
    await this.db.query(`INSERT INTO affiliate_clicks (offer_id, sub_id, session_id, country_code, referrer) VALUES ($1,$2,$3,$4,$5)`,
      [o.id, subId, (req.cookies?.vid as string | undefined) ?? null, o.country_code, (req.headers.referer ?? '').slice(0, 500) || null]);
    const url = new URL(o.tracked_url);
    if (url.protocol !== 'https:') throw new NotFoundException();
    const subParam = process.env.AFFILIATE_SUBID_PARAM;
    if (subParam && !url.searchParams.has(subParam)) url.searchParams.set(subParam, subId);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.redirect(302, url.toString());
  }

  /** Contact form (S19). Stored for the Customer Support agent; replies are sent by a person. */
  @Post('contact') @HttpCode(201)
  async contact(@Body() body: unknown) {
    const p = z.object({
      email: z.string().email().max(254), subject: z.string().max(200).optional(), message: z.string().min(10).max(5000),
      website: z.string().max(0).optional(), // honeypot: must stay empty
    }).safeParse(body);
    if (!p.success) throw new BadRequestException('please give a valid email and a message of at least 10 characters');
    const recent = Number((await this.db.query(`SELECT count(*) n FROM customer_enquiries WHERE email=$1 AND created_at > now() - interval '1 hour'`, [p.data.email])).rows[0].n);
    if (recent >= 5) throw new BadRequestException('too many messages; please wait before sending another');
    const id = (await this.db.query(`INSERT INTO customer_enquiries (email, subject, body) VALUES ($1,$2,$3) RETURNING id`, [p.data.email, p.data.subject ?? null, p.data.message])).rows[0].id;
    // Customer Support (A41) is event-driven: queue it to triage on the next agent tick.
    await this.db.query(`INSERT INTO agent_tasks (agent_code, created_by, kind, dedupe_key) VALUES ('A41','api','run_now',$1) ON CONFLICT (dedupe_key) DO NOTHING`, [`a41-enquiry:${id}`]);
    return { ok: true };
  }

  /** Price-drop / back-in-stock alerts (S18). Double opt-in handled by the email agent once SMTP is configured. */
  @Post('alerts') @HttpCode(201)
  async alert(@Body() body: unknown) {
    const p = z.object({
      email: z.string().email().max(254), productSlug: z.string().regex(/^[a-z0-9-]{1,200}$/),
      kind: z.enum(['price_drop', 'back_in_stock']), targetPrice: z.number().positive().optional(),
      currency: z.string().regex(/^[A-Z]{3}$/).optional(), country: Country.optional(),
    }).safeParse(body);
    if (!p.success) throw new BadRequestException('invalid input');
    const prod = (await this.db.query(`SELECT id FROM products WHERE slug=$1`, [p.data.productSlug])).rows[0];
    if (!prod) throw new NotFoundException();
    const r = await this.db.query(`INSERT INTO price_alerts (email, product_id, kind, target_price, currency_code, country_code) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [p.data.email, prod.id, p.data.kind, p.data.targetPrice ?? null, p.data.currency ?? null, p.data.country ?? null]);
    return { id: r.rows[0].id };
  }

  /** Marketing consent (S17.7). Opt-out always wins and is immediate. */
  @Post('consent') @HttpCode(200)
  async consent(@Body() body: unknown, @Req() req: Request) {
    const p = z.object({ email: z.string().email().max(254), channel: z.enum(['email', 'web_push']), status: z.enum(['opted_in', 'opted_out']), source: z.string().max(100) }).safeParse(body);
    if (!p.success) throw new BadRequestException();
    await this.db.query(`INSERT INTO marketing_consent (email, channel, status, source, ip) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (email, channel) DO UPDATE SET status=EXCLUDED.status, source=EXCLUDED.source, ip=EXCLUDED.ip, changed_at=now()`,
      [p.data.email, p.data.channel, p.data.status, p.data.source, req.ip ?? null]);
    return { ok: true };
  }

  /** First-party analytics (S25). Only called by the site after cookie consent for non-essential tracking. */
  @Post('events') @HttpCode(204)
  async event(@Body() body: unknown, @Req() req: Request) {
    const p = z.object({
      event: z.enum(['page_view', 'search', 'tool_use', 'add_to_cart', 'checkout_start']),
      sessionId: z.string().max(64), path: z.string().max(500), source: z.string().max(100).optional(), medium: z.string().max(50).optional(),
      country: Country.optional(), props: z.record(z.string(), z.union([z.string().max(200), z.number(), z.boolean()])).optional(),
    }).safeParse(body);
    if (!p.success) throw new BadRequestException();
    await this.db.query(`INSERT INTO analytics_events (event, session_id, path, source, medium, country_code, props) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [p.data.event, p.data.sessionId, p.data.path, p.data.source ?? null, p.data.medium ?? null, p.data.country ?? null, JSON.stringify(p.data.props ?? {})]);
  }

  @Get('meta/markets')
  async markets() {
    const countries = (await this.db.query(`SELECT code, name, currency_code, languages, direct_sales_enabled FROM countries WHERE is_active ORDER BY name`)).rows;
    const categories = (await this.db.query(`SELECT slug, name, parent_id IS NULL top FROM categories WHERE status='active' AND parent_id IS NULL ORDER BY sort_order`)).rows;
    return { countries, categories };
  }
}
