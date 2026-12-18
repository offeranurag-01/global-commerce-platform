/**
 * Supplier portal and buyer RFQ quotes (owner procurement mandate 17 Dec 2026, Phase B, D16).
 *
 * - A supplier signs in with a normal BuySense account (password + emailed code) and registers a company. It stays
 *   `pending` until the owner verifies it in Admin → Procurement; nothing about a pending or rejected supplier is public,
 *   and no supplier is ever presented to shoppers as a partner.
 * - Suppliers upload a catalogue as CSV. Rows are stored for review; they are not published to the shop here.
 * - Verified suppliers see open, confirmed business RFQs (product, quantity, deadline, destination; never the buyer's
 *   email, company or budget) and submit one quote each.
 * - Buyers see quotes on their own RFQs under /account/rfqs, ranked by compareQuotes() (deterministic total cost), with
 *   suppliers named "Supplier A, B…" until the buyer asks to proceed. "Proceed" is not a purchase: it tells BuySense
 *   to confirm the order with the supplier and send a PayPal payment request. No code here charges or pays anyone.
 */
import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, Req, Res, UseGuards,
  BadRequestException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { sendMail, smtpConfig, outreachStopValid, syncSupplierShop, buyerCampaignStats } from '@gacp/db';
import { compareQuotes, type ParsedQuote, FEE_SCHEDULES, SUPPLIER_TERMS_VERSIONS, currentSupplierTermsVersion, upcomingSupplierTermsVersion, supplierStandardRates, termsAccepted, supplierFeeAgreement, transactionFee } from '@gacp/core';
import { InjectPool } from './db.js';
import { AdminGuard, audit, type SessionUser } from './auth.js';
import { loadBuyer, type BuyerUser } from './account.controller.js';

const FORM_LIMIT = { default: { limit: 10, ttl: 60_000 } };
const MAX_CSV_ROWS = 1000;
const KINDS = ['manufacturer', 'distributor', 'wholesaler', 'dropship', 'print_on_demand', 'digital', 'software', 'other'] as const;
const Country = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'Use a 2-letter country code, e.g. US.');
const Uuid = z.string().uuid();
const brand = () => process.env.BRAND_NAME ?? 'BuySense';
const site = () => (process.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '');
const letter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `#${i + 1}`);

const Register = z.object({
  company: z.string().trim().min(2).max(200), contactName: z.string().trim().min(1).max(120),
  website: z.string().trim().url().max(300).refine((u) => u.startsWith('https://') || u.startsWith('http://'), 'Use a full website address.').optional().or(z.literal('')),
  country: Country, phone: z.string().trim().regex(/^\+?[0-9 ()-]{6,20}$/, 'Enter a valid phone number.').optional().or(z.literal('')),
  kind: z.enum(KINDS).default('other'),
  categories: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  shipsTo: z.array(Country).max(50).default([]),
  description: z.string().trim().max(2000).optional(),
  acceptTerms: z.literal(true, 'Please confirm the supplier terms.'),
});

const Quote = z.object({
  unitPrice: z.number().positive().max(10_000_000), quantity: z.number().int().positive().max(10_000_000),
  currency: z.string().regex(/^[A-Z]{3}$/), shipping: z.number().min(0).max(10_000_000).default(0),
  tax: z.number().min(0).max(10_000_000).default(0), fees: z.number().min(0).max(10_000_000).default(0),
  leadDays: z.number().int().min(0).max(365), validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(1000).optional(),
});

/** RFC 4180-ish CSV: quoted fields, doubled quotes, CRLF. Returns rows of cells. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

const CSV_COLUMNS = ['sku', 'title', 'category', 'unit_price', 'currency', 'moq', 'lead_days', 'stock', 'ships_from', 'url', 'us_shipping'] as const;
type CatalogRow = { sku: string; title: string; category: string | null; unitPrice: number; currency: string; moq: number; leadDays: number | null; stock: number | null; shipsFrom: string | null; url: string | null; usShipping: number | null };

export function parseCatalog(text: string): { rows: CatalogRow[]; errors: string[] } {
  const all = parseCsv(text.replace(/^\uFEFF/, ''));
  if (!all.length) return { rows: [], errors: ['The file is empty.'] };
  const head = all[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const idx = Object.fromEntries(CSV_COLUMNS.map((c) => [c, head.indexOf(c)])) as Record<(typeof CSV_COLUMNS)[number], number>;
  const missing = (['sku', 'title', 'unit_price', 'currency'] as const).filter((c) => idx[c] < 0);
  if (missing.length) return { rows: [], errors: [`Missing column(s): ${missing.join(', ')}. The first row must name the columns.`] };
  const body = all.slice(1);
  if (body.length > MAX_CSV_ROWS) return { rows: [], errors: [`Up to ${MAX_CSV_ROWS} rows per upload. Please split the file.`] };
  const rows: CatalogRow[] = []; const errors: string[] = []; const seen = new Set<string>();
  const get = (r: string[], c: (typeof CSV_COLUMNS)[number]) => (idx[c] >= 0 ? (r[idx[c]] ?? '').trim() : '');
  const int = (v: string) => (v === '' ? null : /^\d+$/.test(v) ? Number(v) : NaN);
  body.forEach((r, i) => {
    const line = i + 2; const sku = get(r, 'sku').slice(0, 100); const title = get(r, 'title').slice(0, 300);
    const price = Number(get(r, 'unit_price').replace(/[$,]/g, '')); const cur = get(r, 'currency').toUpperCase();
    const moq = int(get(r, 'moq')); const lead = int(get(r, 'lead_days')); const stock = int(get(r, 'stock'));
    const from = get(r, 'ships_from').toUpperCase(); const url = get(r, 'url');
    const shipRaw = get(r, 'us_shipping').replace(/[$,]/g, ''); const usShip = shipRaw === '' ? null : Number(shipRaw);
    const bad = !sku ? 'sku is empty' : !title ? 'title is empty' : !(price > 0) ? 'unit_price must be a number above 0'
      : !/^[A-Z]{3}$/.test(cur) ? 'currency must be a 3-letter code like USD' : Number.isNaN(moq) || Number.isNaN(lead) || Number.isNaN(stock) ? 'moq, lead_days and stock must be whole numbers'
      : from && !/^[A-Z]{2}$/.test(from) ? 'ships_from must be a 2-letter country code' : url && !/^https?:\/\//.test(url) ? 'url must start with https://'
      : usShip != null && !(usShip >= 0) ? 'us_shipping must be a number (0 or more), per unit, in the item currency'
      : seen.has(sku) ? 'sku appears twice' : null;
    if (bad) { if (errors.length < 20) errors.push(`Row ${line}: ${bad}.`); return; }
    seen.add(sku);
    rows.push({ sku, title, category: get(r, 'category').slice(0, 100) || null, unitPrice: Math.round(price * 100) / 100, currency: cur,
      moq: moq ?? 1, leadDays: lead, stock, shipsFrom: from || null, url: url.slice(0, 500) || null, usShipping: usShip == null ? null : Math.round(usShip * 100) / 100 });
  });
  return { rows, errors };
}

async function ownerAction(db: pg.Pool, a: { kind: string; title: string; reason: string; dedupeKey: string; recommended: string; service: string }) {
  await db.query(`INSERT INTO owner_actions (kind, title, reason, service, created_by, dedupe_key, recommended_response)
                  VALUES ($1,$2,$3,$4,'supplier_portal',$5,$6) ON CONFLICT (dedupe_key) DO NOTHING`,
    [a.kind, a.title, a.reason, a.service, a.dedupeKey, a.recommended]);
}

/** Today for choosing the supplier terms version. Tests may pin it (SUPPLIER_TERMS_TODAY, test mode only) so results do not change on 1 Jan. */
export function termsToday(): Date {
  const pinned = process.env.NODE_ENV === 'test' ? process.env.SUPPLIER_TERMS_TODAY : undefined;
  return pinned ? new Date(`${pinned}T12:00:00Z`) : new Date();
}

@Controller()
export class SupplierController {
  constructor(@InjectPool() private db: pg.Pool) {}

  private async user(req: Request): Promise<BuyerUser> {
    const u = await loadBuyer(this.db, req);
    if (!u) throw new UnauthorizedException('Please sign in.');
    return u;
  }
  private async supplier(req: Request, needVerified = false) {
    const u = await this.user(req);
    const s = (await this.db.query(`SELECT * FROM supplier_accounts WHERE user_id=$1`, [u.id])).rows[0];
    if (!s) throw new ForbiddenException('Register your company first.');
    if (needVerified && s.status !== 'verified') throw new ForbiddenException('Your supplier account is not verified yet.');
    return { u, s };
  }

  @Get('supplier/me')
  async me(@Req() req: Request) {
    const u = await this.user(req);
    const s = (await this.db.query(`SELECT id, company, website, country_code, contact_name, phone, kind, categories, ships_to, description, status, status_note, shop_listing, shop_synced_at, shop_sync_result, rfq_alerts, created_at,
      terms_version, terms_accepted_at, rfq_rate::float, business_rate::float
      FROM supplier_accounts WHERE user_id=$1`, [u.id])).rows[0] ?? null;
    const counts = s ? (await this.db.query(`SELECT (SELECT count(*)::int FROM supplier_catalog_items WHERE supplier_id=$1) items,
      (SELECT count(*)::int FROM rfq_quotes WHERE supplier_id=$1) quotes`, [s.id])).rows[0] : null;
    // Suppliers keep the version they accepted; one who has not accepted yet sees the version current today.
    const cur = currentSupplierTermsVersion(termsToday()); const next = upcomingSupplierTermsVersion(termsToday());
    const std = (s && supplierStandardRates(s)) ?? cur.rates;
    const terms = s ? { current: cur.version, accepted: termsAccepted(s), acceptedVersion: termsAccepted(s) ? s.terms_version : null, acceptedAt: s.terms_accepted_at,
      upcoming: next ? { version: next.version, effectiveFrom: next.effectiveFrom } : null,
      rates: { rfq: s.rfq_rate ?? std.rfq ?? null, business: s.business_rate ?? std.business ?? null, indiaDesk: std.india_desk ?? null } } : null;
    return { email: u.email, supplier: s, counts, terms };
  }

  /** Supplier accepts the published supplier terms (owner item 8). Stored with the version accepted; audited. */
  @Post('supplier/terms/accept') @HttpCode(200) @Throttle(FORM_LIMIT)
  async acceptTerms(@Body() body: unknown, @Req() req: Request) {
    const { u, s } = await this.supplier(req);
    const p = z.object({ version: z.string(), accept: z.literal(true) }).safeParse(body);
    if (!p.success) throw new BadRequestException('Tick the box to accept the supplier terms.');
    const version = currentSupplierTermsVersion(termsToday()).version;
    if (p.data.version !== version) throw new BadRequestException('The terms have changed. Please reload the page and read the current version.');
    if (s.status === 'rejected' || s.status === 'suspended') throw new ForbiddenException('This supplier account cannot accept terms.');
    await this.db.query(`UPDATE supplier_accounts SET terms_version=$2, terms_accepted_at=now(), terms_accepted_by=$3, updated_at=now() WHERE id=$1`, [s.id, version, u.id]);
    await audit(this.db, u.id, 'supplier_terms_accepted', 'supplier_account', s.id, { version }, req.ip);
    return { ok: true, version };
  }

  @Post('supplier/register') @HttpCode(201) @Throttle(FORM_LIMIT)
  async register(@Body() body: unknown, @Req() req: Request) {
    const u = await this.user(req);
    const p = Register.safeParse(body);
    if (!p.success) throw new BadRequestException(p.error.issues[0]?.message ?? 'Please check the form.');
    const d = p.data;
    const host = d.website ? new URL(d.website).hostname.replace(/^www\./, '').toLowerCase() : null;
    const prospect = host ? (await this.db.query(`SELECT id FROM partner_prospects WHERE host=$1`, [host])).rows[0]?.id ?? null : null;
    const r = await this.db.query(`INSERT INTO supplier_accounts (user_id, company, website, country_code, contact_name, phone, kind, categories, ships_to, description, prospect_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      ON CONFLICT (user_id) DO UPDATE SET company=EXCLUDED.company, website=EXCLUDED.website, country_code=EXCLUDED.country_code, contact_name=EXCLUDED.contact_name,
        phone=EXCLUDED.phone, kind=EXCLUDED.kind, categories=EXCLUDED.categories, ships_to=EXCLUDED.ships_to, description=EXCLUDED.description,
        prospect_id=coalesce(supplier_accounts.prospect_id, EXCLUDED.prospect_id), updated_at=now()
      RETURNING id, status, (xmax = 0) created`,
      [u.id, d.company, d.website || null, d.country, d.contactName, d.phone || null, d.kind, d.categories, d.shipsTo, d.description || null, prospect]);
    const row = r.rows[0];
    if (row.created) {
      if (prospect) await this.db.query(`UPDATE partner_prospects SET status='applied', updated_at=now() WHERE id=$1 AND status IN ('prospect','contacted','replied')`, [prospect]);
      await ownerAction(this.db, { kind: 'authorisation', service: 'suppliers', dedupeKey: `supplier-verify-${row.id}`,
        title: `Verify new supplier: ${d.company} (${d.country})`,
        reason: `${d.company} registered as a ${d.kind.replace(/_/g, ' ')} supplier (${d.website || 'no website'}; ${u.email}). Unverified suppliers cannot see RFQs or quote.`,
        recommended: 'Check the website, business address and contact, then press Verify (with a note of what you checked) or Reject in Admin → Procurement → Suppliers.' });
    }
    return { id: row.id, status: row.status };
  }

  @Put('supplier/catalog') @HttpCode(200) @Throttle(FORM_LIMIT)
  async uploadCatalog(@Body() body: unknown, @Req() req: Request) {
    const { s } = await this.supplier(req);
    if (s.status === 'rejected' || s.status === 'suspended') throw new ForbiddenException('This supplier account cannot upload.');
    const p = z.object({ csv: z.string().min(1).max(95_000) }).safeParse(body);
    if (!p.success) throw new BadRequestException('Paste or choose a CSV file (up to about 90 KB; split bigger files).');
    const { rows, errors } = parseCatalog(p.data.csv);
    if (errors.length) return { saved: 0, errors };
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      for (const r of rows) {
        await client.query(`INSERT INTO supplier_catalog_items (supplier_id, sku, title, category, unit_price, currency_code, moq, lead_days, stock, ships_from, url, us_shipping)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
          ON CONFLICT (supplier_id, sku) DO UPDATE SET title=EXCLUDED.title, category=EXCLUDED.category, unit_price=EXCLUDED.unit_price, currency_code=EXCLUDED.currency_code,
            moq=EXCLUDED.moq, lead_days=EXCLUDED.lead_days, stock=EXCLUDED.stock, ships_from=EXCLUDED.ships_from, url=EXCLUDED.url, us_shipping=EXCLUDED.us_shipping, updated_at=now()`,
          [s.id, r.sku, r.title, r.category, r.unitPrice, r.currency, r.moq, r.leadDays, r.stock, r.shipsFrom, r.url, r.usShipping]);
      }
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
    // Item 10: if the owner switched shop listing on for this supplier, the shop follows the new catalogue (cost, stock, items).
    const shop = s.shop_listing === 'on' ? await syncSupplierShop(this.db, s.id) : null;
    return { saved: rows.length, errors: [], shop };
  }

  /** Daily RFQ alert emails on/off (owner item 4). */
  @Put('supplier/alerts') @HttpCode(200)
  async setAlerts(@Body() body: unknown, @Req() req: Request) {
    const { s } = await this.supplier(req);
    const p = z.object({ on: z.boolean() }).safeParse(body);
    if (!p.success) throw new BadRequestException();
    await this.db.query(`UPDATE supplier_accounts SET rfq_alerts=$2, updated_at=now() WHERE id=$1`, [s.id, p.data.on]);
    return { ok: true, rfqAlerts: p.data.on };
  }

  @Get('supplier/catalog')
  async catalog(@Req() req: Request) {
    const { s } = await this.supplier(req);
    return (await this.db.query(`SELECT sku, title, category, unit_price::float unit_price, currency_code, moq, lead_days, stock, ships_from, url, us_shipping::float us_shipping, updated_at
      FROM supplier_catalog_items WHERE supplier_id=$1 ORDER BY updated_at DESC, sku LIMIT 500`, [s.id])).rows;
  }

  /** Open RFQs for verified suppliers: no buyer email, company or budget is shown. */
  @Get('supplier/rfqs')
  async openRfqs(@Req() req: Request) {
    const { s } = await this.supplier(req, true);
    return (await this.db.query(`SELECT r.id, r.request_text, r.details, r.quantity, r.needed_by, r.country_code, r.created_at, r.expires_at,
        q.id quote_id, q.status quote_status, q.unit_price::float quote_unit_price, q.currency_code quote_currency
      FROM shopping_requests r LEFT JOIN rfq_quotes q ON q.request_id=r.id AND q.supplier_id=$1
      WHERE r.kind='business' AND r.active AND r.confirmed_at IS NOT NULL AND r.expires_at > now()
        AND (cardinality($2::text[]) = 0 OR r.country_code IS NULL OR r.country_code = ANY($2::text[]))
      ORDER BY r.created_at DESC LIMIT 100`, [s.id, s.ships_to])).rows;
  }

  @Post('supplier/rfqs/:id/quote') @HttpCode(201) @Throttle(FORM_LIMIT)
  async quote(@Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    if (!Uuid.safeParse(id).success) throw new BadRequestException();
    const { s } = await this.supplier(req, true);
    if (!termsAccepted(s)) throw new ForbiddenException('Please accept the supplier terms (at the top of the portal) before you quote.');
    const p = Quote.safeParse(body);
    if (!p.success) throw new BadRequestException(p.error.issues[0]?.message ?? 'Please check the quote.');
    const d = p.data;
    const today = new Date().toISOString().slice(0, 10);
    if (d.validUntil < today) throw new BadRequestException('"Valid until" must be today or later.');
    const r = (await this.db.query(`SELECT id, email, request_text, quantity, stop_token FROM shopping_requests
      WHERE id=$1 AND kind='business' AND active AND confirmed_at IS NOT NULL AND expires_at > now()`, [id])).rows[0];
    if (!r) throw new NotFoundException('This RFQ is closed.');
    const existing = (await this.db.query(`SELECT status FROM rfq_quotes WHERE request_id=$1 AND supplier_id=$2`, [id, s.id])).rows[0];
    if (existing && existing.status !== 'submitted' && existing.status !== 'withdrawn') throw new BadRequestException(`Your quote is already ${existing.status}.`);
    const q = (await this.db.query(`INSERT INTO rfq_quotes (request_id, supplier_id, unit_price, quantity, currency_code, shipping, tax, fees, lead_days, valid_until, notes)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      ON CONFLICT (request_id, supplier_id) DO UPDATE SET unit_price=EXCLUDED.unit_price, quantity=EXCLUDED.quantity, currency_code=EXCLUDED.currency_code,
        shipping=EXCLUDED.shipping, tax=EXCLUDED.tax, fees=EXCLUDED.fees, lead_days=EXCLUDED.lead_days, valid_until=EXCLUDED.valid_until, notes=EXCLUDED.notes,
        status='submitted', updated_at=now()
      RETURNING id, (xmax = 0) created`, [id, s.id, d.unitPrice, d.quantity, d.currency, d.shipping, d.tax, d.fees, d.leadDays, d.validUntil, d.notes || null])).rows[0];
    if (q.created && smtpConfig(process.env)) {
      await sendMail(this.db, process.env, { kind: 'rfq_quote', to: r.email, relatedId: q.id,
        subject: `New quote on your ${brand()} RFQ: ${String(r.request_text).slice(0, 60)}`,
        text: `A verified supplier has quoted on your request "${r.request_text}".\n\nCompare all quotes by total cost: ${site()}/account/rfqs\n(Sign in with the email this RFQ was sent from.)\n\nNothing is ordered or charged unless you choose to proceed and then pay a PayPal request from us.\n\nStop emails about this request: ${site()}/api/requests/stop?token=${r.stop_token}\n\n${brand()}` });
    }
    return { id: q.id, status: 'submitted' };
  }

  @Post('supplier/quotes/:id/withdraw') @HttpCode(200)
  async withdraw(@Param('id') id: string, @Req() req: Request) {
    if (!Uuid.safeParse(id).success) throw new BadRequestException();
    const { s } = await this.supplier(req, true);
    const r = await this.db.query(`UPDATE rfq_quotes SET status='withdrawn', updated_at=now() WHERE id=$1 AND supplier_id=$2 AND status='submitted' RETURNING id`, [id, s.id]);
    if (!r.rowCount) throw new BadRequestException('Only a submitted quote can be withdrawn.');
    return { ok: true };
  }

  @Get('supplier/quotes')
  async myQuotes(@Req() req: Request) {
    const { s } = await this.supplier(req);
    return (await this.db.query(`SELECT q.id, q.status, q.unit_price::float unit_price, q.quantity, q.currency_code, q.shipping::float shipping, q.tax::float tax, q.fees::float fees,
        q.lead_days, q.valid_until, q.created_at, r.request_text, r.country_code
      FROM rfq_quotes q JOIN shopping_requests r ON r.id=q.request_id WHERE q.supplier_id=$1 ORDER BY q.created_at DESC LIMIT 200`, [s.id])).rows;
  }

  // ---- Buyer side --------------------------------------------------------------------------------------------------

  @Get('account/rfqs')
  async buyerRfqs(@Req() req: Request) {
    const u = await this.user(req);
    const rfqs = (await this.db.query(`SELECT id, request_text, details, quantity, max_price::float max_price, currency_code, needed_by, country_code, active, confirmed_at, expires_at, created_at
      FROM shopping_requests WHERE kind='business' AND lower(email::text)=lower($1) ORDER BY created_at DESC LIMIT 50`, [u.email])).rows;
    const out = [];
    for (const r of rfqs) {
      const quotes = (await this.db.query(`SELECT q.id, q.status, q.unit_price::float unit_price, q.quantity, q.currency_code, q.shipping::float shipping, q.tax::float tax,
          q.fees::float fees, q.lead_days, q.valid_until, q.notes, s.company, s.country_code
        FROM rfq_quotes q JOIN supplier_accounts s ON s.id=q.supplier_id
        WHERE q.request_id=$1 AND q.status IN ('submitted','accepted') AND s.status='verified' ORDER BY q.created_at`, [r.id])).rows;
      const days = r.needed_by ? Math.max(0, Math.ceil((new Date(r.needed_by).getTime() - Date.now()) / 86400_000)) : undefined;
      const parsed: ParsedQuote[] = quotes.map((q, i) => ({ supplier: `Supplier ${letter(i)}`, currency: q.currency_code, unitPrice: q.unit_price, quantity: q.quantity,
        shipping: q.shipping, tax: q.tax, otherFees: q.fees, deliveryDays: q.lead_days, warrantyMonths: null, paymentTerms: null,
        validUntil: new Date(q.valid_until).toISOString().slice(0, 10), notes: q.notes }));
      const comparison = parsed.length ? compareQuotes(parsed, { quantity: r.quantity ?? undefined, neededWithinDays: days }) : null;
      out.push({ ...r, quotes: quotes.map((q, i) => ({ id: q.id, label: `Supplier ${letter(i)}`, status: q.status, shipsFrom: q.country_code,
        company: q.status === 'accepted' ? q.company : null, unitPrice: q.unit_price, quantity: q.quantity, currency: q.currency_code,
        shipping: q.shipping, tax: q.tax, fees: q.fees, leadDays: q.lead_days, validUntil: q.valid_until, notes: q.notes })), comparison });
    }
    return out;
  }

  /** Buyer asks to proceed with one quote. Not a purchase: the owner confirms with the supplier and sends a PayPal request. */
  @Post('account/rfqs/:rid/quotes/:qid/proceed') @HttpCode(200) @Throttle(FORM_LIMIT)
  async proceed(@Param('rid') rid: string, @Param('qid') qid: string, @Req() req: Request) {
    if (!Uuid.safeParse(rid).success || !Uuid.safeParse(qid).success) throw new BadRequestException();
    const u = await this.user(req);
    const q = (await this.db.query(`SELECT q.*, s.company, s.status supplier_status, s.terms_version, s.terms_accepted_at, s.rfq_rate, s.business_rate, s.rate_agreement_ref,
      su.email supplier_email, r.request_text, r.email buyer_email
      FROM rfq_quotes q JOIN supplier_accounts s ON s.id=q.supplier_id JOIN users su ON su.id=s.user_id JOIN shopping_requests r ON r.id=q.request_id
      WHERE q.id=$1 AND q.request_id=$2 AND r.kind='business' AND lower(r.email::text)=lower($3)`, [qid, rid, u.email])).rows[0];
    if (!q || q.supplier_status !== 'verified') throw new NotFoundException();
    if (q.status !== 'submitted') throw new BadRequestException(`This quote is ${q.status}.`);
    if (new Date(q.valid_until).getTime() + 86400_000 < Date.now()) throw new BadRequestException('This quote has expired.');
    const total = Number(q.unit_price) * q.quantity + Number(q.shipping) + Number(q.tax) + Number(q.fees);
    // The one commission this order would carry under the supplier's accepted terms (basis excludes tax and shipping).
    // Recorded as expected only: not revenue until paid, delivered and past the 30-day return window.
    const agreement = supplierFeeAgreement(q, 'rfq');
    const fee = transactionFee({ amount: Number(q.unit_price) * q.quantity + Number(q.fees), currency: q.currency_code, origin: 'rfq', agreements: agreement ? [agreement] : [] });
    await this.db.query(`UPDATE rfq_quotes SET status='accepted', decided_at=now(), updated_at=now(),
      commission_kind=$2, commission_rate=$3, commission_amount=$4, commission_ref=$5 WHERE id=$1`,
      [qid, fee.kind, fee.kind ? fee.rate : null, fee.kind ? fee.fee : null, agreement?.agreementRef ?? null]);
    await this.db.query(`UPDATE shopping_requests SET active=false WHERE id=$1`, [rid]);
    await ownerAction(this.db, { kind: 'agreement', service: 'rfq', dedupeKey: `rfq-proceed-${qid}`,
      title: `Buyer wants to proceed: ${q.quantity} × ${String(q.request_text).slice(0, 60)} from ${q.company} (${total.toFixed(2)} ${q.currency_code})`,
      reason: `Buyer ${u.email} chose ${q.company}'s quote (unit ${Number(q.unit_price).toFixed(2)}, total ${total.toFixed(2)} ${q.currency_code}, lead ${q.lead_days} days). Expected commission: ${fee.kind ? `${(fee.rate * 100).toFixed(2)}% of ${fee.basis.toFixed(2)} = ${fee.fee.toFixed(2)} ${q.currency_code} (${fee.reason}), due 30 days after delivery` : `none (${fee.reason})`}. Nothing has been charged or ordered.`,
      recommended: `Confirm stock, terms and your commission with ${q.company} (${q.supplier_email}), then send the buyer a PayPal payment request. Pay the supplier only after the buyer has paid.` });
    if (smtpConfig(process.env)) {
      await sendMail(this.db, process.env, { kind: 'supplier_notice', to: q.supplier_email, relatedId: qid,
        subject: `${brand()}: a buyer chose your quote`,
        text: `Good news: the buyer for "${q.request_text}" chose your quote (${q.quantity} × ${Number(q.unit_price).toFixed(2)} ${q.currency_code}, total ${total.toFixed(2)} ${q.currency_code}).\n\nThis is not an order yet. Our team will contact you to confirm stock and terms before the buyer pays. Please don't ship anything until we confirm in writing.\n\n${brand()}` });
    }
    return { ok: true, status: 'accepted', message: 'Thanks. We will confirm with the supplier and email you a secure PayPal payment request. Nothing has been charged.' };
  }
}

@Controller('admin')
@UseGuards(AdminGuard)
export class SupplierAdminController {
  constructor(@InjectPool() private db: pg.Pool) {}

  @Get('procurement/suppliers')
  async list() {
    return (await this.db.query(`SELECT s.id, s.company, s.website, s.country_code, s.contact_name, s.phone, s.kind, s.categories, s.ships_to, s.description, s.status, s.status_note,
        s.created_at, s.decided_at, u.email, s.terms_version, s.terms_accepted_at, s.rfq_rate::float, s.business_rate::float, s.rate_agreement_ref, s.shop_listing, s.shop_agreement_note, s.shop_agreement_at, s.shop_synced_at, s.shop_sync_result,
        (SELECT count(*)::int FROM supplier_catalog_items c WHERE c.supplier_id=s.id) items,
        (SELECT count(*)::int FROM supplier_catalog_items c WHERE c.supplier_id=s.id AND c.ships_from='US' AND c.currency_code='USD' AND c.us_shipping IS NOT NULL AND c.moq=1) us_items,
        (SELECT count(*)::int FROM offers o JOIN product_feeds f ON f.id=s.shop_feed_id WHERE o.source_merchant=f.merchant_name AND o.status='active') shop_live,
        (SELECT count(*)::int FROM rfq_quotes q WHERE q.supplier_id=s.id) quotes
      FROM supplier_accounts s JOIN users u ON u.id=s.user_id ORDER BY (s.status='pending') DESC, s.created_at DESC LIMIT 200`)).rows;
  }

  /**
   * Agreed RFQ orders (buyer chose a quote): the owner records what really happened, so commission is counted only when
   * earned (paid, delivered, 30-day return window closed, net of refunds). Admin only, audited. Nothing here moves money.
   */
  @Get('procurement/rfq-orders')
  async rfqOrders() {
    return (await this.db.query(`SELECT q.id, q.quantity, q.unit_price::float unit_price, q.currency_code, q.commission_kind, q.commission_rate::float commission_rate,
        q.commission_amount::float commission_amount, q.decided_at, q.order_confirmed_at, q.gmv_evidence, q.gmv_evidence_ref, q.buyer_paid_at, q.delivered_at, q.refunded_amount::float refunded_amount, q.cancelled_at,
        r.request_text, s.company
      FROM rfq_quotes q JOIN shopping_requests r ON r.id=q.request_id JOIN supplier_accounts s ON s.id=q.supplier_id
      WHERE q.status='accepted' AND NOT q.is_synthetic ORDER BY q.decided_at DESC LIMIT 100`)).rows;
  }

  @Post('procurement/rfq-orders/:id/:event') @HttpCode(200)
  async rfqOrderEvent(@Param('id') id: string, @Param('event') event: string, @Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    if (!Uuid.safeParse(id).success || !['confirmed', 'paid', 'delivered', 'refund', 'cancelled'].includes(event)) throw new BadRequestException();
    const q = (await this.db.query(`SELECT id, order_confirmed_at, buyer_paid_at, delivered_at, cancelled_at, quantity, unit_price, fees, refunded_amount FROM rfq_quotes WHERE id=$1 AND status='accepted'`, [id])).rows[0];
    if (!q) throw new NotFoundException();
    if (q.cancelled_at) throw new BadRequestException('This order is cancelled.');
    if (event === 'confirmed') {
      // GMV log (owner's $1B GMV strategy): only orders backed by a PO, invoice or written supplier confirmation count.
      const ev = z.object({ evidence: z.enum(['purchase_order', 'invoice', 'supplier_confirmation']), ref: z.string().trim().min(3).max(200) }).safeParse(body ?? {});
      if (!ev.success) throw new BadRequestException('Say which document confirms the order (purchase order, invoice or supplier confirmation) and its number or reference.');
      if (q.order_confirmed_at) throw new BadRequestException('Already confirmed.');
      await this.db.query(`UPDATE rfq_quotes SET order_confirmed_at=now(), gmv_evidence=$2, gmv_evidence_ref=$3, updated_at=now() WHERE id=$1`, [id, ev.data.evidence, ev.data.ref]);
    } else if (event === 'paid') {
      if (q.buyer_paid_at) throw new BadRequestException('Already marked paid.');
      await this.db.query(`UPDATE rfq_quotes SET buyer_paid_at=now(), updated_at=now() WHERE id=$1`, [id]);
    } else if (event === 'delivered') {
      if (!q.buyer_paid_at) throw new BadRequestException('Mark the buyer\'s payment first.');
      if (q.delivered_at) throw new BadRequestException('Already marked delivered.');
      await this.db.query(`UPDATE rfq_quotes SET delivered_at=now(), updated_at=now() WHERE id=$1`, [id]);
    } else if (event === 'refund') {
      const amount = z.object({ amount: z.number().positive() }).safeParse(body ?? {});
      if (!amount.success) throw new BadRequestException('Give the refunded amount (goods value, excluding tax and shipping).');
      const goods = Number(q.unit_price) * q.quantity + Number(q.fees);
      if (Number(q.refunded_amount) + amount.data.amount > goods + 0.001) throw new BadRequestException(`Refunds can't exceed the goods value (${goods.toFixed(2)}).`);
      await this.db.query(`UPDATE rfq_quotes SET refunded_amount=refunded_amount+$2, updated_at=now() WHERE id=$1`, [id, amount.data.amount]);
    } else {
      if (q.delivered_at) throw new BadRequestException('Delivered orders are refunded, not cancelled.');
      await this.db.query(`UPDATE rfq_quotes SET cancelled_at=now(), updated_at=now() WHERE id=$1`, [id]);
    }
    await audit(this.db, req.user.id, `rfq_order_${event}`, 'rfq_quote', id, event === 'refund' || event === 'confirmed' ? body as Record<string, unknown> : undefined, req.ip);
    return { ok: true };
  }

  /** Division revenue by month (view division_revenue_monthly): earned commission is revenue; expected never is. */
  @Get('divisions/revenue')
  async divisionRevenue() {
    return (await this.db.query(`SELECT month, source, currency_code, revenue::float revenue, expected::float expected, transactions FROM division_revenue_monthly ORDER BY month DESC, source`)).rows;
  }

  /** Supplier outreach (A37): today's numbers and the on/off switch for the owner. */
  @Get('procurement/outreach')
  async outreach() {
    const settings = (await this.db.query(`SELECT value FROM system_settings WHERE key='supplier_outreach'`)).rows[0]?.value ?? null;
    const n = async (sql: string) => Number((await this.db.query(sql)).rows[0].n);
    return { settings,
      sentToday: await n(`SELECT count(*) n FROM outreach_log WHERE direction='out' AND status='sent' AND buyer_prospect_id IS NULL AND sent_at >= date_trunc('day', now())`),
      sent7d: await n(`SELECT count(*) n FROM outreach_log WHERE direction='out' AND status='sent' AND buyer_prospect_id IS NULL AND sent_at > now() - interval '7 days'`),
      replies7d: await n(`SELECT count(*) n FROM outreach_log WHERE direction='in' AND buyer_prospect_id IS NULL AND created_at > now() - interval '7 days'`),
      suppressed: await n(`SELECT count(*) n FROM outreach_suppressions`),
      withEmail: await n(`SELECT count(*) n FROM partner_prospects WHERE contact_email IS NOT NULL AND status='prospect'`),
      recent: (await this.db.query(`SELECT l.direction, l.to_email, l.subject, l.status, l.step, coalesce(l.sent_at, l.created_at) at, coalesce(p.name, b.name) as name,
          CASE WHEN l.buyer_prospect_id IS NOT NULL THEN 'buyer' ELSE 'supplier' END audience
        FROM outreach_log l LEFT JOIN partner_prospects p ON p.id=l.prospect_id LEFT JOIN buyer_prospects b ON b.id=l.buyer_prospect_id ORDER BY coalesce(l.sent_at, l.created_at) DESC LIMIT 30`)).rows,
      buyers: {
        settings: (await this.db.query(`SELECT value FROM system_settings WHERE key='buyer_outreach'`)).rows[0]?.value ?? null,
        sentToday: await n(`SELECT count(*) n FROM outreach_log WHERE direction='out' AND status='sent' AND buyer_prospect_id IS NOT NULL AND sent_at >= date_trunc('day', now())`),
        sent7d: await n(`SELECT count(*) n FROM outreach_log WHERE direction='out' AND status='sent' AND buyer_prospect_id IS NOT NULL AND sent_at > now() - interval '7 days'`),
        replies7d: await n(`SELECT count(*) n FROM outreach_log WHERE direction='in' AND buyer_prospect_id IS NOT NULL AND created_at > now() - interval '7 days'`),
        waiting: await n(`SELECT count(*) n FROM buyer_prospects WHERE status='prospect' AND contact_email IS NOT NULL`),
        byCountry: (await this.db.query(`SELECT country_code, count(*)::int prospects, count(*) FILTER (WHERE status<>'prospect')::int contacted FROM buyer_prospects GROUP BY 1 ORDER BY 2 DESC`)).rows,
        // Daily-tactic campaigns and their results (sends, replies, opt-outs, RFQs from the same company domain).
        campaigns: (await this.db.query(`SELECT value FROM system_settings WHERE key='buyer_campaigns'`)).rows[0]?.value ?? [],
        campaignStats: await buyerCampaignStats(this.db),
      },
      // Free company finder (owner 17 Dec 17:49 UTC): open company data + each company's own contact page.
      crawl: (await this.db.query(`SELECT count(*) FILTER (WHERE status='queued')::int queued, count(*) FILTER (WHERE status='found')::int found,
          count(*) FILTER (WHERE status='found' AND role='supplier')::int suppliers, count(*) FILTER (WHERE status='no_email')::int no_email,
          count(*) FILTER (WHERE status='blocked')::int blocked, count(DISTINCT country_code)::int countries FROM company_candidates`)).rows[0] };
  }

  /**
   * Set the buyer-email campaigns (daily tactics). Only the subject and opening paragraph of first emails change; caps, countries
   * allowed in buyer_outreach (no EU), published-address and opt-out rules stay. Admin only, audited.
   */
  @Put('procurement/buyer-campaigns') @HttpCode(200)
  async setBuyerCampaigns(@Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    const allowed = (((await this.db.query(`SELECT value FROM system_settings WHERE key='buyer_outreach'`)).rows[0]?.value?.countries ?? []) as string[]);
    const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
    const p = z.array(z.object({
      id: z.string().regex(/^[a-z0-9-]{3,40}$/), from: day, to: day,
      countries: z.array(z.string().regex(/^[A-Z]{2}$/)).min(1).max(10), segments: z.array(z.string().trim().min(3).max(80)).min(1).max(6),
      subject: z.string().trim().min(5).max(80), lead: z.string().trim().min(40).max(700),
    }).refine((c) => c.from <= c.to, 'from must be on or before to')).max(6).safeParse(body);
    if (!p.success) throw new BadRequestException(p.error.issues[0]?.message ?? 'Invalid campaigns.');
    if (new Set(p.data.map((c) => c.id)).size !== p.data.length) throw new BadRequestException('Campaign ids must be unique.');
    for (const c of p.data) {
      const bad = c.countries.filter((x) => !allowed.includes(x));
      if (bad.length) throw new BadRequestException(`${bad.join(', ')} not in the buyer outreach countries (${allowed.join(', ')}).`);
      if (/https?:\/\//i.test(c.subject + c.lead)) throw new BadRequestException('No links in campaign text: the email already links to the RFQ page.');
    }
    await this.db.query(`INSERT INTO system_settings (key, value, updated_by) VALUES ('buyer_campaigns', $1::jsonb, $2)
      ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now(), updated_by=EXCLUDED.updated_by`, [JSON.stringify(p.data), req.user.id]);
    await audit(this.db, req.user.id, 'buyer_campaigns_set', 'system_settings', 'buyer_campaigns', { ids: p.data.map((c) => c.id) }, req.ip);
    return { ok: true, campaigns: p.data };
  }

  @Post('procurement/outreach/:state') @HttpCode(200)
  async setOutreach(@Param('state') state: string, @Req() req: { user: SessionUser; ip?: string }) {
    if (!['on', 'off'].includes(state)) throw new BadRequestException();
    await this.db.query(`UPDATE system_settings SET value = value || jsonb_build_object('enabled', $1::boolean), updated_at=now(), updated_by=$2 WHERE key='supplier_outreach'`, [state === 'on', req.user.id]);
    await audit(this.db, req.user.id, `supplier_outreach_${state}`, 'system_settings', 'supplier_outreach', undefined, req.ip);
    return { ok: true, enabled: state === 'on' };
  }

  /** Buyer outreach (owner item 6) pause/resume, separate from supplier outreach. */
  /** Owner: let a held buyer-email ramp rise again (held automatically on bounces, complaints or throttling). */
  @Post('procurement/buyer-ramp/resume') @HttpCode(200)
  async resumeBuyerRamp(@Req() req: { user: SessionUser; ip?: string }) {
    await this.db.query(`UPDATE system_settings SET value = value - 'rampHeld', updated_at=now(), updated_by=$1 WHERE key='buyer_outreach'`, [req.user.id]);
    await audit(this.db, req.user.id, 'buyer_ramp_resume', 'system_settings', 'buyer_outreach', undefined, req.ip);
    return { ok: true };
  }

  @Post('procurement/buyer-outreach/:state') @HttpCode(200)
  async setBuyerOutreach(@Param('state') state: string, @Req() req: { user: SessionUser; ip?: string }) {
    if (!['on', 'off'].includes(state)) throw new BadRequestException();
    await this.db.query(`UPDATE system_settings SET value = value || jsonb_build_object('enabled', $1::boolean), updated_at=now(), updated_by=$2 WHERE key='buyer_outreach'`, [state === 'on', req.user.id]);
    await audit(this.db, req.user.id, `buyer_outreach_${state}`, 'system_settings', 'buyer_outreach', undefined, req.ip);
    return { ok: true, enabled: state === 'on' };
  }

  /**
   * Owner item 10: sell this verified supplier's US-stocked items in the shop. Switching on records the supplier's written dropship
   * agreement (binding, so admin/owner only, with a note saying where it is). Off withdraws every item from the shop.
   */
  @Post('procurement/suppliers/:id/shop/:state') @HttpCode(200)
  async shopListing(@Param('id') id: string, @Param('state') state: string, @Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    if (!Uuid.safeParse(id).success || !['on', 'off'].includes(state)) throw new BadRequestException();
    const note = z.object({ agreement: z.string().trim().max(1000).optional() }).parse(body ?? {}).agreement ?? '';
    const s = (await this.db.query(`SELECT id, status, terms_version, terms_accepted_at FROM supplier_accounts WHERE id=$1`, [id])).rows[0];
    if (!s) throw new NotFoundException();
    if (state === 'on') {
      if (s.status !== 'verified') throw new BadRequestException('Verify the supplier first.');
      if (!termsAccepted(s)) throw new BadRequestException('The supplier has not accepted the current supplier terms yet.');
      if (note.length < 10) throw new BadRequestException('Say where the supplier\'s written dropship agreement is (e.g. "email 18 Dec: blind ship to US customers, prices held 30 days, returns accepted 30 days").');
      await this.db.query(`UPDATE supplier_accounts SET shop_listing='on', shop_agreement_note=$2, shop_agreement_at=now(), shop_agreement_by=$3, updated_at=now() WHERE id=$1`, [id, note, req.user.id]);
    } else await this.db.query(`UPDATE supplier_accounts SET shop_listing='off', updated_at=now() WHERE id=$1`, [id]);
    await audit(this.db, req.user.id, `supplier_shop_${state}`, 'supplier_account', id, state === 'on' ? { agreement: note } : undefined, req.ip);
    return { ok: true, shop: await syncSupplierShop(this.db, id) };
  }

  /**
   * A supplier-specific commission rate (percent, inside the owner's ranges), agreed in writing. Empty values go back to the
   * standard rate. Binding, so admin only, audited, and the note must say where the written agreement is.
   */
  @Post('procurement/suppliers/:id/rates') @HttpCode(200)
  async setRates(@Param('id') id: string, @Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    if (!Uuid.safeParse(id).success) throw new BadRequestException();
    const pct = z.union([z.number(), z.null()]).optional();
    const p = z.object({ rfqPercent: pct, businessPercent: pct, agreement: z.string().trim().max(500).optional() }).safeParse(body ?? {});
    if (!p.success) throw new BadRequestException('Give rates as percentages, e.g. 0.75.');
    const rfq = p.data.rfqPercent == null ? null : p.data.rfqPercent / 100;
    const business = p.data.businessPercent == null ? null : p.data.businessPercent / 100;
    // Ranges come from the terms version the supplier accepted (or today's version if none yet): suppliers keep their version.
    const sv = (await this.db.query(`SELECT terms_version, terms_accepted_at FROM supplier_accounts WHERE id=$1`, [id])).rows[0];
    if (!sv) throw new NotFoundException();
    const tv = termsAccepted(sv) ? SUPPLIER_TERMS_VERSIONS[sv.terms_version]! : currentSupplierTermsVersion(termsToday());
    const ranges = FEE_SCHEDULES[tv.schedule]!.ranges;
    const fmt = (n: number) => `${+(n * 100).toFixed(2)}%`;
    for (const [k, v, label] of [['rfq', rfq, 'RFQ'], ['business', business, 'Business']] as const) {
      const r = ranges[k]; if (v == null || !r) continue;
      if (r.min === r.max && v !== r.min) throw new BadRequestException(`${label} commission is fixed at ${fmt(r.min)} under supplier terms ${tv.version}.`);
      if (!(v >= r.min && v <= r.max)) throw new BadRequestException(`${label} commission must be between ${fmt(r.min)} and ${fmt(r.max)} under supplier terms ${tv.version}.`);
    }
    const note = p.data.agreement ?? '';
    if ((rfq != null || business != null) && note.length < 10) throw new BadRequestException('Say where the written rate agreement is (e.g. "email 19 Dec, 0.75% RFQ for 12 months").');
    const r = await this.db.query(`UPDATE supplier_accounts SET rfq_rate=$2, business_rate=$3, rate_agreement_ref=$4, updated_at=now() WHERE id=$1 RETURNING id`,
      [id, rfq, business, rfq != null || business != null ? note : null]);
    if (!r.rowCount) throw new NotFoundException();
    await audit(this.db, req.user.id, 'supplier_rates_set', 'supplier_account', id, { rfq, business, agreement: note || null }, req.ip);
    return { ok: true, termsVersion: tv.version, rfqRate: rfq ?? tv.rates.rfq ?? null, businessRate: business ?? tv.rates.business ?? null };
  }

  @Post('procurement/suppliers/:id/:decision') @HttpCode(200)
  async decide(@Param('id') id: string, @Param('decision') decision: string, @Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    const status = ({ verify: 'verified', reject: 'rejected', suspend: 'suspended' } as Record<string, string>)[decision];
    if (!Uuid.safeParse(id).success || !status) throw new BadRequestException();
    const note = z.object({ note: z.string().trim().max(1000).optional() }).parse(body ?? {}).note ?? '';
    if (status === 'verified' && note.length < 5) throw new BadRequestException('Write what you checked (e.g. website, address, phone call) before verifying.');
    const s = (await this.db.query(`UPDATE supplier_accounts SET status=$2, status_note=$3, decided_by=$4, decided_at=now(), updated_at=now() WHERE id=$1
      RETURNING id, company, user_id, prospect_id`, [id, status, note || null, req.user.id])).rows[0];
    if (!s) throw new NotFoundException();
    await this.db.query(`UPDATE owner_actions SET status='done', resolved_at=now() WHERE dedupe_key=$1 AND status IN ('open','in_progress')`, [`supplier-verify-${id}`]);
    await audit(this.db, req.user.id, `supplier_${decision}`, 'supplier_account', id, { note }, req.ip);
    if (status !== 'verified') await syncSupplierShop(this.db, id); // a rejected or suspended supplier's items leave the shop
    const email = (await this.db.query(`SELECT email FROM users WHERE id=$1`, [s.user_id])).rows[0]?.email;
    if (email && smtpConfig(process.env) && status !== 'suspended') {
      await sendMail(this.db, process.env, { kind: 'supplier_notice', to: email, relatedId: id,
        subject: status === 'verified' ? `${brand()}: your supplier account is verified` : `${brand()}: about your supplier application`,
        text: status === 'verified'
          ? `Your supplier account for ${s.company} is verified. You can now see open business RFQs and send quotes: ${site()}/supplier\n\n${brand()}`
          : `Thank you for applying as a supplier with ${s.company}. We can't verify the account at the moment.${note ? `\n\nReason: ${note}` : ''}\n\nYou can reply to this email with more details.\n\n${brand()}` });
    }
    return { ok: true, status };
  }
}

/** One-click opt-out for supplier outreach emails (link + List-Unsubscribe-Post). Valid tokens only; idempotent. */
@Controller('outreach')
export class OutreachController {
  constructor(@InjectPool() private db: pg.Pool) {}
  private async stop(e: unknown, t: unknown) {
    const email = String(e ?? '').trim().toLowerCase();
    if (!email.includes('@') || email.length > 254 || !outreachStopValid(process.env, email, String(t ?? ''))) return false;
    await this.db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ($1,'opt_out') ON CONFLICT DO NOTHING`, [email]);
    await this.db.query(`UPDATE partner_prospects SET status='not_suitable', status_evidence=coalesce(status_evidence,'') || ' Opted out of outreach.', updated_at=now()
      WHERE contact_email=$1 AND status IN ('prospect','contacted')`, [email]);
    return true;
  }
  @Get('stop')
  async stopGet(@Query('e') e: string, @Query('t') t: string, @Res() res: Response) {
    const ok = await this.stop(e, t);
    res.status(ok ? 200 : 400).type('html').send(`<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>BuySense</title><body style="font-family:sans-serif;max-width:560px;margin:60px auto;padding:0 16px">
      <h1>${ok ? 'You are unsubscribed' : 'This link is not valid'}</h1><p>${ok ? 'BuySense will not email this address about supplier partnerships again.' : 'Please reply "stop" to our email instead and we will remove you.'}</p></body>`);
  }
  @Post('stop') @HttpCode(200)
  async stopPost(@Query('e') e: string, @Query('t') t: string) {
    if (!(await this.stop(e, t))) throw new BadRequestException('Invalid link');
    return { ok: true };
  }
}
