/**
 * BuySense API v1 and MCP server (owner procurement mandate 17 Dec 2026, Phase C, D17).
 *
 * - Keys: a signed-in BuySense account creates up to 3 keys at /developers/keys. Only a SHA-256 hash is stored; the full
 *   key is shown once. Keys can be revoked. Free beta limits: 1,000 calls a day and 60 a minute per key (per key row).
 * - Metering: every authenticated call is counted per key, day and endpoint (api_usage_daily) for future usage billing.
 *   Prices are the owner's decision; nothing is charged here.
 * - API v1 (Bearer key): product search, product offers, deterministic quote comparison, RFQ creation (the buyer must
 *   confirm by email, exactly like /rfq/new), and usage.
 * - MCP (POST /mcp, JSON-RPC 2.0, streamable HTTP with JSON responses): the same capabilities as tools for AI agents.
 * Ranking is by text relevance and price only; commission is never an input. No endpoint buys, pays or refunds.
 */
import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, Res, UseGuards, Injectable,
  BadRequestException, ForbiddenException, HttpException, HttpStatus, NotFoundException, UnauthorizedException,
  type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { compareQuotes, normaliseQuote, buyTiming } from '@gacp/core';
import { InjectPool } from './db.js';
import { AdminGuard } from './auth.js';
import { sha256 } from './security.js';
import { loadBuyer } from './account.controller.js';
import { DivisionsController } from './divisions.controller.js';
import { PublicController } from './public.controller.js';

const MAX_KEYS = 3;
const site = () => (process.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '');
const Country = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/);
export interface ApiCaller { keyId: string; userId: string; dailyLimit: number; usedToday: number }
type KeyedRequest = Request & { apiKey?: ApiCaller };

/** Per-process sliding minute window (the API runs as one Node process on Hostinger). */
const minuteHits = new Map<string, number[]>();
function minuteAllowed(keyId: string, limit: number): boolean {
  const now = Date.now(); const hits = (minuteHits.get(keyId) ?? []).filter((t) => now - t < 60_000);
  if (hits.length >= limit) { minuteHits.set(keyId, hits); return false; }
  hits.push(now); minuteHits.set(keyId, hits); return true;
}
export const resetApiMinuteWindowsForTests = () => minuteHits.clear();

function readKey(req: Request): string | null {
  const h = req.headers.authorization;
  if (typeof h === 'string' && /^Bearer\s+bsk_/i.test(h)) return h.replace(/^Bearer\s+/i, '').trim();
  const x = req.headers['x-api-key'];
  return typeof x === 'string' && x.startsWith('bsk_') ? x.trim() : null;
}

/** Checks the key, enforces per-minute and daily limits, meters the call. Endpoint label = route path. */
export async function authenticateApiCall(db: pg.Pool, req: Request, res: Response | null, endpoint: string): Promise<ApiCaller> {
  const key = readKey(req);
  if (!key || key.length > 100) throw new UnauthorizedException('Send your API key as "Authorization: Bearer bsk_…". Create one at ' + site() + '/developers/keys');
  const k = (await db.query(`SELECT k.id, k.user_id, k.daily_limit, k.per_minute FROM api_keys k JOIN users u ON u.id=k.user_id
    WHERE k.key_hash=$1 AND k.status='active' AND u.deleted_at IS NULL`, [sha256(key)])).rows[0];
  if (!k) throw new UnauthorizedException('This API key is not valid or was revoked.');
  if (!minuteAllowed(k.id, k.per_minute)) throw new HttpException(`Rate limit: ${k.per_minute} calls a minute per key.`, HttpStatus.TOO_MANY_REQUESTS);
  const used = Number((await db.query(`SELECT coalesce(sum(calls),0) n FROM api_usage_daily WHERE key_id=$1 AND day=current_date`, [k.id])).rows[0].n);
  if (used >= k.daily_limit) throw new HttpException(`Daily limit reached (${k.daily_limit} calls). It resets at 00:00 UTC.`, HttpStatus.TOO_MANY_REQUESTS);
  await db.query(`INSERT INTO api_usage_daily (key_id, day, endpoint, calls) VALUES ($1, current_date, $2, 1)
    ON CONFLICT (key_id, day, endpoint) DO UPDATE SET calls = api_usage_daily.calls + 1`, [k.id, endpoint]);
  await db.query(`UPDATE api_keys SET last_used_at=now() WHERE id=$1`, [k.id]);
  res?.setHeader('X-RateLimit-Limit', String(k.daily_limit));
  res?.setHeader('X-RateLimit-Remaining', String(Math.max(0, k.daily_limit - used - 1)));
  return { keyId: k.id, userId: k.user_id, dailyLimit: k.daily_limit, usedToday: used + 1 };
}

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(@InjectPool() private db: pg.Pool) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<KeyedRequest>(); const res = ctx.switchToHttp().getResponse<Response>();
    const route = (req.route?.path as string | undefined) ?? req.path;
    req.apiKey = await authenticateApiCall(this.db, req, res, `${req.method} ${route}`.slice(0, 80));
    return true;
  }
}

// ---- Shared capability functions (API v1 and MCP tools) ------------------------------------------------------------

const SearchQ = z.object({ q: z.string().trim().min(1).max(200), country: Country.optional(), maxPrice: z.coerce.number().positive().optional(), limit: z.coerce.number().int().min(1).max(50).default(10) });

export async function searchProducts(db: pg.Pool, input: unknown) {
  const p = SearchQ.safeParse(input);
  if (!p.success) throw new BadRequestException('Give q (what to find); optional country (2 letters), maxPrice, limit (1-50).');
  const { q, country, maxPrice, limit } = p.data;
  const r = await db.query(`
    WITH best AS (
      SELECT DISTINCT ON (o.product_id) o.product_id, o.price, o.currency_code, o.shipping_price, o.country_code, o.availability, o.price_observed_at, o.model
        FROM offers o WHERE o.status='active' AND ($2::char(2) IS NULL OR o.country_code=$2) ORDER BY o.product_id, o.price)
    SELECT p.slug, p.title, c.slug category, b.price::float price, b.shipping_price::float shipping, b.currency_code currency, b.country_code country,
           b.availability, b.price_observed_at, b.model,
           (SELECT count(*)::int FROM offers o2 WHERE o2.product_id=p.id AND o2.status='active') offers,
           (SELECT i.url FROM product_images i WHERE i.product_id=p.id ORDER BY i.sort_order LIMIT 1) image
      FROM products p JOIN best b ON b.product_id=p.id LEFT JOIN categories c ON c.id=p.category_id
     WHERE p.status='active' AND p.merged_into IS NULL AND NOT p.is_synthetic
       AND (p.search_tsv @@ plainto_tsquery('simple', $1) OR p.title ILIKE '%' || $1 || '%')
       AND ($3::numeric IS NULL OR b.price <= $3)
     ORDER BY ts_rank(p.search_tsv, plainto_tsquery('simple', $1)) DESC, b.price ASC
     LIMIT $4`, [q, country ?? null, maxPrice ?? null, limit]);
  await db.query(`INSERT INTO search_history (query, country_code, results) VALUES ($1,$2,$3)`, [q.slice(0, 200), country ?? null, r.rowCount]);
  return {
    query: q, count: r.rowCount,
    results: r.rows.map((x) => ({ slug: x.slug, title: x.title, category: x.category, lowestPrice: x.price, shipping: x.shipping, currency: x.currency, country: x.country,
      availability: x.availability, priceCheckedAt: x.price_observed_at, soldBy: ['dropship', 'print_on_demand', 'digital'].includes(x.model) ? 'BuySense' : 'partner store',
      offers: x.offers, image: x.image, url: `${site()}/p/${x.slug}` })),
    note: 'Ranked by relevance, then price. Prices change; check the product page before buying.',
  };
}

export async function getProduct(db: pg.Pool, slug: string) {
  if (!/^[a-z0-9-]{1,200}$/.test(slug)) throw new BadRequestException('Give a product slug from search results.');
  const p = (await db.query(`SELECT p.id, p.slug, p.title, p.description, c.slug category FROM products p LEFT JOIN categories c ON c.id=p.category_id
    WHERE p.slug=$1 AND p.status='active' AND p.merged_into IS NULL AND NOT p.is_synthetic`, [slug])).rows[0];
  if (!p) throw new NotFoundException('No such product.');
  const offers = (await db.query(`SELECT o.price::float price, o.shipping_price::float shipping, o.currency_code currency, o.country_code country, o.availability,
      o.price_observed_at, o.model, o.source_merchant FROM offers o WHERE o.product_id=$1 AND o.status='active' ORDER BY o.currency_code, o.price + coalesce(o.shipping_price,0)`, [p.id])).rows;
  // When to buy: lowest live offer vs the daily lows we recorded (same rules as the product page; no prediction).
  const hist = (await db.query(`SELECT h.price::float price, h.currency_code currency, h.observed_at, o.id offer_id,
      CASE WHEN o.status='active' THEN NULL ELSE coalesce(o.price_observed_at, h.observed_at) END valid_until
      FROM price_history h JOIN offers o ON o.id=h.offer_id WHERE o.product_id=$1 AND h.observed_at > now() - interval '120 days' ORDER BY h.observed_at DESC LIMIT 2000`, [p.id])).rows;
  const cheapest = [...offers].sort((a, b) => a.price - b.price)[0];
  const timing = buyTiming(hist.map((h) => ({ price: h.price, currency: h.currency, observedAt: h.observed_at, offerId: h.offer_id, validUntil: h.valid_until })),
    cheapest ? { price: cheapest.price, currency: cheapest.currency } : null);
  return { slug: p.slug, title: p.title, description: p.description, category: p.category, url: `${site()}/p/${p.slug}`,
    buyTiming: { verdict: timing.verdict, headline: timing.headline, reason: timing.reason, currency: timing.currency, current: timing.current, low: timing.low, high: timing.high,
      median: timing.median, vsMedianPct: timing.vsMedianPct, daysTracked: timing.daysTracked, windowDays: timing.windowDays },
    offers: offers.map((o) => ({ price: o.price, shipping: o.shipping, total: o.shipping == null ? null : Math.round((o.price + o.shipping) * 100) / 100, currency: o.currency,
      country: o.country, availability: o.availability, priceCheckedAt: o.price_observed_at,
      seller: ['dropship', 'print_on_demand', 'digital'].includes(o.model) ? 'BuySense' : (o.source_merchant ?? 'partner store') })),
    note: 'Offers ordered by price plus known shipping, per currency. buyTiming compares today\'s lowest price with the prices we recorded; it is not a forecast. Buy on the product page; this API never places orders.' };
}

const CompareIn = z.object({ quotes: z.array(z.record(z.string(), z.unknown())).min(2).max(20), quantity: z.number().int().positive().optional(), neededWithinDays: z.number().int().min(0).optional() });
export function compareQuotesApi(input: unknown) {
  const p = CompareIn.safeParse(input);
  if (!p.success) throw new BadRequestException('Give quotes: 2 to 20 objects with supplier, currency, unitPrice, quantity, shipping, tax, otherFees, deliveryDays.');
  return compareQuotes(p.data.quotes.map((q, i) => normaliseQuote(q, `Quote ${i + 1}`)), { quantity: p.data.quantity, neededWithinDays: p.data.neededWithinDays });
}

async function usage(db: pg.Pool, keyId: string) {
  const k = (await db.query(`SELECT name, prefix, daily_limit, per_minute FROM api_keys WHERE id=$1`, [keyId])).rows[0];
  const today = (await db.query(`SELECT endpoint, calls FROM api_usage_daily WHERE key_id=$1 AND day=current_date ORDER BY calls DESC`, [keyId])).rows;
  const used = today.reduce((s, r) => s + r.calls, 0);
  return { key: { name: k.name, prefix: k.prefix }, plan: 'free beta', dailyLimit: k.daily_limit, perMinute: k.per_minute, usedToday: used, remainingToday: Math.max(0, k.daily_limit - used), byEndpoint: today };
}

// ---- API v1 --------------------------------------------------------------------------------------------------------

@Controller('v1')
@UseGuards(ApiKeyGuard)
export class ApiV1Controller {
  constructor(@InjectPool() private db: pg.Pool) {}
  @Get('products') search(@Query() q: Record<string, string>) { return searchProducts(this.db, q); }
  @Get('products/:slug') product(@Param('slug') slug: string) { return getProduct(this.db, slug); }
  @Post('quotes/compare') @HttpCode(200) compare(@Body() body: unknown) { return compareQuotesApi(body); }
  /** Same as the /rfq/new form: the buyer gets a confirmation email; nothing happens until they confirm. */
  @Post('rfqs') @HttpCode(201) rfq(@Body() body: unknown) { return new DivisionsController(this.db).rfq(body); }
  /** Price Watch (owner 18 Dec 2026): same as /watch; the shopper confirms by email before anything is sent. */
  @Post('watches') @HttpCode(201) watch(@Body() body: unknown) { return new PublicController(this.db).shoppingRequest(body, true); }
  @Get('usage') me(@Req() req: KeyedRequest) { return usage(this.db, req.apiKey!.keyId); }
}

// ---- MCP server (JSON-RPC 2.0 over HTTP POST) ----------------------------------------------------------------------

const MCP_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
export const MCP_TOOLS = [
  { name: 'search_products', title: 'Search BuySense products',
    description: 'Search real products and their lowest current offer on BuySense. Ranked by relevance then price (never by commission).',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'What to find, e.g. "mesh office chair"' }, country: { type: 'string', description: '2-letter delivery country, e.g. US' },
      max_price: { type: 'number', description: 'Highest acceptable price' }, limit: { type: 'integer', minimum: 1, maximum: 50 } }, required: ['query'] },
    annotations: { readOnlyHint: true } },
  { name: 'get_product', title: 'Get product offers',
    description: 'All live offers for one product (price, shipping, currency, seller, when the price was checked), its page URL, and buyTiming: whether today\'s lowest price is a good price, typical or high against the prices recorded over the last 90 days (answers "should I buy now or wait?"; never a forecast).',
    inputSchema: { type: 'object', properties: { slug: { type: 'string', description: 'Product slug from search_products' } }, required: ['slug'] },
    annotations: { readOnlyHint: true } },
  { name: 'compare_quotes', title: 'Compare supplier quotes',
    description: 'Deterministic total-cost comparison of 2-20 supplier quotes (unit price x quantity + shipping + tax + fees), with deadline check. Never converts currencies.',
    inputSchema: { type: 'object', properties: { quotes: { type: 'array', minItems: 2, maxItems: 20, items: { type: 'object', properties: {
      supplier: { type: 'string' }, currency: { type: 'string' }, unitPrice: { type: 'number' }, quantity: { type: 'number' }, shipping: { type: 'number' }, tax: { type: 'number' },
      otherFees: { type: 'number' }, deliveryDays: { type: 'number' } } } }, quantity: { type: 'integer' }, needed_within_days: { type: 'integer' } }, required: ['quotes'] },
    annotations: { readOnlyHint: true } },
  { name: 'create_rfq', title: 'Post a request for quotation',
    description: 'Post a business request for quotation on BuySense for your user. Only with the user\'s consent: they receive an email and must confirm it; verified suppliers can then quote. Nothing is bought or charged.',
    inputSchema: { type: 'object', properties: { email: { type: 'string' }, product: { type: 'string' }, quantity: { type: 'integer' }, max_unit_price: { type: 'number' },
      currency: { type: 'string', description: '3 letters, e.g. USD' }, needed_by: { type: 'string', description: 'YYYY-MM-DD' }, country: { type: 'string' }, company: { type: 'string' }, details: { type: 'string' } },
      required: ['email', 'product', 'quantity'] }, // 23 Dec: price ceiling and currency optional (USD default)
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true } },
  { name: 'create_price_watch', title: 'Start a BuySense Price Watch',
    description: 'Watch for a product for your user: BuySense checks live offers from authorised stores every hour and emails matches at or under the maximum price (optionally a preferred brand and delivery country) for 30, 60 or 90 days. Only with the user\'s consent: they receive an email and must confirm it. Nothing is bought or charged.',
    inputSchema: { type: 'object', properties: { email: { type: 'string' }, product: { type: 'string', description: 'What to watch for, e.g. "27-inch 4K monitor"' }, max_price: { type: 'number' },
      currency: { type: 'string', description: '3 letters, e.g. USD' }, brand: { type: 'string' }, country: { type: 'string', description: '2-letter delivery country' }, days: { type: 'integer', enum: [30, 60, 90] } },
      required: ['email', 'product', 'max_price', 'currency'] },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true } },
];

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
const rpcError = (id: Rpc['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

@Controller('mcp')
export class McpController {
  constructor(@InjectPool() private db: pg.Pool) {}

  @Get() info(@Res() res: Response) {
    res.status(405).setHeader('Allow', 'POST');
    res.json({ message: 'BuySense MCP server: POST JSON-RPC 2.0 here with "Authorization: Bearer <API key>". Docs: ' + site() + '/developers/docs' });
  }

  @Post() @HttpCode(200)
  async rpc(@Body() body: Rpc, @Req() req: Request, @Res() res: Response) {
    if (!body || typeof body !== 'object' || Array.isArray(body) || body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
      res.status(400).json(rpcError(null, -32600, 'Invalid JSON-RPC request')); return;
    }
    const isNotification = body.id === undefined;
    let caller: ApiCaller;
    try { caller = await authenticateApiCall(this.db, req, res, `MCP ${body.method}`.slice(0, 80)); }
    catch (e) {
      const status = e instanceof HttpException ? e.getStatus() : 500;
      if (status === 401) res.setHeader('WWW-Authenticate', 'Bearer');
      res.status(status).json(rpcError(body.id, -32001, (e as Error).message)); return;
    }
    if (isNotification) { res.status(202).end(); return; }
    const reply = (result: unknown) => res.json({ jsonrpc: '2.0', id: body.id, result });
    switch (body.method) {
      case 'initialize': {
        const asked = String(body.params?.protocolVersion ?? '');
        return void reply({ protocolVersion: MCP_VERSIONS.includes(asked) ? asked : MCP_VERSIONS[0], capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'buysense', title: 'BuySense', version: '1.0.0' },
          instructions: 'BuySense product search, offers, quote comparison and RFQs. Read-only except create_rfq and create_price_watch, which need the user\'s email confirmation. Never buys or pays.' });
      }
      case 'ping': return void reply({});
      case 'tools/list': return void reply({ tools: MCP_TOOLS });
      case 'tools/call': {
        const name = String(body.params?.name ?? ''); const a = (body.params?.arguments ?? {}) as Record<string, unknown>;
        if (!MCP_TOOLS.some((t) => t.name === name)) return void res.json(rpcError(body.id, -32602, `Unknown tool: ${name}`));
        try {
          const out = name === 'search_products' ? await searchProducts(this.db, { q: a.query, country: a.country, maxPrice: a.max_price, limit: a.limit })
            : name === 'get_product' ? await getProduct(this.db, String(a.slug ?? ''))
            : name === 'compare_quotes' ? compareQuotesApi({ quotes: a.quotes, quantity: a.quantity, neededWithinDays: a.needed_within_days })
            : name === 'create_price_watch' ? await new PublicController(this.db).shoppingRequest({ email: a.email, request: a.product, maxPrice: a.max_price, currency: typeof a.currency === 'string' ? a.currency.toUpperCase() : a.currency,
                brand: a.brand, country: typeof a.country === 'string' ? a.country.toUpperCase() : undefined, days: a.days }, true)
            : await new DivisionsController(this.db).rfq({ email: a.email, product: a.product, quantity: a.quantity, maxUnitPrice: a.max_unit_price, currency: typeof a.currency === 'string' ? a.currency.toUpperCase() : a.currency,
                neededBy: a.needed_by, country: typeof a.country === 'string' ? a.country.toUpperCase() : undefined, company: a.company, details: a.details });
          return void reply({ content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out, isError: false });
        } catch (e) {
          await this.db.query(`UPDATE api_usage_daily SET errors=errors+1 WHERE key_id=$1 AND day=current_date AND endpoint=$2`, [caller.keyId, `MCP ${body.method}`.slice(0, 80)]);
          return void reply({ content: [{ type: 'text', text: (e as Error).message }], isError: true });
        }
      }
      default: return void res.json(rpcError(body.id, -32601, `Method not found: ${body.method}`));
    }
  }
}

// ---- Key management (signed-in BuySense account) and admin view ----------------------------------------------------

@Controller('developer')
export class DeveloperKeysController {
  constructor(@InjectPool() private db: pg.Pool) {}
  private async me(req: Request) { const u = await loadBuyer(this.db, req); if (!u) throw new UnauthorizedException('Please sign in.'); return u; }

  @Get('keys')
  async list(@Req() req: Request) {
    const u = await this.me(req);
    return (await this.db.query(`SELECT k.id, k.name, k.prefix, k.status, k.daily_limit, k.per_minute, k.created_at, k.last_used_at,
        coalesce((SELECT sum(calls)::int FROM api_usage_daily d WHERE d.key_id=k.id AND d.day=current_date),0) used_today,
        coalesce((SELECT sum(calls)::int FROM api_usage_daily d WHERE d.key_id=k.id AND d.day > current_date - 30),0) used_30d
      FROM api_keys k WHERE k.user_id=$1 ORDER BY k.created_at DESC`, [u.id])).rows;
  }

  @Post('keys') @HttpCode(201) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async create(@Body() body: unknown, @Req() req: Request) {
    const u = await this.me(req);
    const p = z.object({ name: z.string().trim().min(1).max(60) }).safeParse(body);
    if (!p.success) throw new BadRequestException('Give the key a name, e.g. "My shopping agent".');
    const n = Number((await this.db.query(`SELECT count(*) n FROM api_keys WHERE user_id=$1 AND status='active'`, [u.id])).rows[0].n);
    if (n >= MAX_KEYS) throw new ForbiddenException(`Up to ${MAX_KEYS} active keys. Revoke one first.`);
    const secret = randomBytes(24).toString('base64url'); const key = `bsk_live_${secret}`; const prefix = key.slice(0, 13);
    const row = (await this.db.query(`INSERT INTO api_keys (user_id, name, prefix, key_hash) VALUES ($1,$2,$3,$4) RETURNING id, name, prefix, daily_limit, per_minute, created_at`,
      [u.id, p.data.name, prefix, sha256(key)])).rows[0];
    return { ...row, key, note: 'Copy this key now. It is shown only once.' };
  }

  @Post('keys/:id/revoke') @HttpCode(200)
  async revoke(@Param('id') id: string, @Req() req: Request) {
    const u = await this.me(req);
    if (!z.string().uuid().safeParse(id).success) throw new BadRequestException();
    const r = await this.db.query(`UPDATE api_keys SET status='revoked', revoked_at=now() WHERE id=$1 AND user_id=$2 AND status='active' RETURNING id`, [id, u.id]);
    if (!r.rowCount) throw new NotFoundException();
    return { ok: true };
  }
}

@Controller('admin')
@UseGuards(AdminGuard)
export class DeveloperAdminController {
  constructor(@InjectPool() private db: pg.Pool) {}
  @Get('developer/usage')
  async usage() {
    const keys = (await this.db.query(`SELECT k.prefix, k.name, k.status, u.email, k.created_at, k.last_used_at,
        coalesce((SELECT sum(calls)::int FROM api_usage_daily d WHERE d.key_id=k.id AND d.day=current_date),0) today,
        coalesce((SELECT sum(calls)::int FROM api_usage_daily d WHERE d.key_id=k.id AND d.day > current_date - 30),0) last30
      FROM api_keys k JOIN users u ON u.id=k.user_id ORDER BY last30 DESC, k.created_at DESC LIMIT 200`)).rows;
    const endpoints = (await this.db.query(`SELECT endpoint, sum(calls)::int calls, sum(errors)::int errors FROM api_usage_daily WHERE day > current_date - 30 GROUP BY 1 ORDER BY 2 DESC`)).rows;
    return { keys, endpoints };
  }
}
