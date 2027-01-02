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
import { sendMail, smtpConfig, outreachStopValid, syncSupplierShop, buyerCampaignStats, parseCatalog, saveCatalog, syncCatalogFeed, checkFeedUrl, recordWhatsappConsent } from '@gacp/db';
import { hideContacts, compareQuotes, type ParsedQuote, FEE_SCHEDULES, SUPPLIER_TERMS_VERSIONS, currentSupplierTermsVersion, upcomingSupplierTermsVersion, supplierStandardRates, termsAccepted, supplierFeeAgreement, transactionFee, rfqFeePerRequest, RFQ_FEE_LIMITS, isCountryCode, parseHold } from '@gacp/core';
import { InjectPool } from './db.js';
import { AdminGuard, audit, type SessionUser } from './auth.js';
import { utmTag } from './utm.js';
import { loadBuyer, type BuyerUser } from './account.controller.js';
import { isServedCountry, notTestRequestSql, whatsappDigits, canEmailCountry, excludedTrade, withoutContacts } from '@gacp/core';

const FORM_LIMIT = { default: { limit: 10, ttl: 60_000 } };
const KINDS = ['manufacturer', 'distributor', 'wholesaler', 'dropship', 'print_on_demand', 'digital', 'software', 'other'] as const;
const Country = z.string().trim().toUpperCase().refine(isCountryCode, 'Choose a country from the list.');
const Uuid = z.string().uuid();
const brand = () => process.env.BRAND_NAME ?? 'BuySense';
const site = () => (process.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '');
const letter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `#${i + 1}`);

const Register = z.object({
  company: z.string().trim().min(2).max(200), contactName: z.string().trim().min(1).max(120),
  website: z.string().trim().url().max(300).refine((u) => u.startsWith('https://') || u.startsWith('http://'), 'Use a full website address.').optional().or(z.literal('')),
  country: z.string().trim().toUpperCase().refine(isServedCountry, 'Choose a country from the list.'), phone: z.string().trim().regex(/^\+?[0-9 ()-]{6,20}$/, 'Enter a valid phone number.').optional().or(z.literal('')),
  kind: z.enum(KINDS).default('other'),
  categories: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  shipsTo: z.array(Country).max(250).default([]),
  description: z.string().trim().max(2000).optional(),
  /** Owner 23 Dec: what the business buys (any company can be a buyer too) and consent to a free public page. */
  buys: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  publicPage: z.boolean().default(false),
  whatsappConsent: z.boolean().default(false),
  acceptTerms: z.literal(true, 'Please confirm the supplier terms.'),
  utmSource: z.string().max(200).optional(), utmCampaign: z.string().max(200).optional(), // where the business came from (link tags only)
});

/** The public page address: company name in words plus 6 characters of the account id (stable, unique). */
export const pageSlug = (company: string, id: string) =>
  `${company.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'company'}-${id.replace(/-/g, '').slice(0, 6)}`;

/** Admin: BuySense's own price for a supplier quote (owner 31 Dec 2026). Blank extras keep the supplier's figures. */
const OurPrice = z.object({
  unitPrice: z.number().positive().max(1e9),
  shipping: z.number().min(0).max(1e9).optional(), tax: z.number().min(0).max(1e9).optional(), fees: z.number().min(0).max(1e9).optional(),
  leadDays: z.number().int().min(0).max(3650).optional(),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().trim().max(1000).optional(),
});
const Quote = z.object({
  unitPrice: z.number().positive().max(10_000_000), quantity: z.number().int().positive().max(10_000_000),
  currency: z.string().regex(/^[A-Z]{3}$/), shipping: z.number().min(0).max(10_000_000).default(0),
  tax: z.number().min(0).max(10_000_000).default(0), fees: z.number().min(0).max(10_000_000).default(0),
  leadDays: z.number().int().min(0).max(365), validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(1000).optional(),
});

/** RFC 4180-ish CSV: quoted fields, doubled quotes, CRLF. Returns rows of cells. */
// Catalogue CSV parsing lives in @gacp/db so the daily catalogue-link sync (worker) uses exactly the same rules.
export { parseCsv, parseCatalog } from '@gacp/db';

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
      catalog_feed_url, catalog_feed_synced_at, catalog_feed_result, public_page, page_slug, buys,
      terms_version, terms_accepted_at, rfq_rate::float, business_rate::float
      FROM supplier_accounts WHERE user_id=$1`, [u.id])).rows[0] ?? null;
    const counts = s ? (await this.db.query(`SELECT (SELECT count(*)::int FROM supplier_catalog_items WHERE supplier_id=$1) items,
      (SELECT count(*)::int FROM rfq_quotes WHERE supplier_id=$1) quotes`, [s.id])).rows[0] : null;
    // Suppliers keep the version they accepted; one who has not accepted yet sees the version current today.
    const cur = currentSupplierTermsVersion(termsToday()); const next = upcomingSupplierTermsVersion(termsToday());
    const std = (s && supplierStandardRates(s)) ?? cur.rates;
    const terms = s ? { current: cur.version, accepted: termsAccepted(s), acceptedVersion: termsAccepted(s) ? s.terms_version : null, acceptedAt: s.terms_accepted_at,
      upcoming: next ? { version: next.version, effectiveFrom: next.effectiveFrom } : null,
      rates: { rfq: s.rfq_rate ?? std.rfq ?? null, business: s.business_rate ?? std.business ?? null, indiaDesk: std.india_desk ?? null },
      rfqFeePerRequest: rfqFeePerRequest(s, termsToday()),
      feeModelPerDeal: (termsAccepted(s) ? SUPPLIER_TERMS_VERSIONS[s.terms_version]! : cur).feeModel === 'per_deal', currentPerDeal: cur.feeModel === 'per_deal' } : null;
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
    if (['rejected', 'suspended', 'removed'].includes(s.status)) throw new ForbiddenException('This supplier account cannot accept terms.');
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
    const wa = d.whatsappConsent ? whatsappDigits(d.phone) : null;
    if (d.whatsappConsent && !wa) throw new BadRequestException('To be contacted on WhatsApp, enter your number with the country code, for example +91 98765 43210.');
    const host = d.website ? new URL(d.website).hostname.replace(/^www\./, '').toLowerCase() : null;
    const prospect = host ? (await this.db.query(`SELECT id FROM partner_prospects WHERE host=$1`, [host])).rows[0]?.id ?? null : null;
    const r = await this.db.query(`INSERT INTO supplier_accounts (user_id, company, website, country_code, contact_name, phone, kind, categories, ships_to, description, prospect_id, buys, public_page, utm_source, utm_campaign)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
      ON CONFLICT (user_id) DO UPDATE SET company=EXCLUDED.company, website=EXCLUDED.website, country_code=EXCLUDED.country_code, contact_name=EXCLUDED.contact_name,
        phone=EXCLUDED.phone, kind=EXCLUDED.kind, categories=EXCLUDED.categories, ships_to=EXCLUDED.ships_to, description=EXCLUDED.description,
        prospect_id=coalesce(supplier_accounts.prospect_id, EXCLUDED.prospect_id), buys=EXCLUDED.buys, public_page=EXCLUDED.public_page, updated_at=now()
      RETURNING id, status, (xmax = 0) created`,
      [u.id, d.company, d.website || null, d.country, d.contactName, d.phone || null, d.kind, d.categories, d.shipsTo, d.description || null, prospect, d.buys, d.publicPage, utmTag(d.utmSource), utmTag(d.utmCampaign)]);
    const row = r.rows[0];
    if (wa) await recordWhatsappConsent(this.db, { phone: wa, email: u.email, source: 'supplier', sourceId: String(row.id) });
    await this.db.query(`UPDATE supplier_accounts SET page_slug=$2 WHERE id=$1 AND page_slug IS NULL`, [row.id, pageSlug(d.company, row.id)]);
    if (row.created) {
      if (prospect) await this.db.query(`UPDATE partner_prospects SET status='applied', updated_at=now() WHERE id=$1 AND status IN ('prospect','contacted','replied')`, [prospect]);
      await ownerAction(this.db, { kind: 'authorisation', service: 'suppliers', dedupeKey: `supplier-verify-${row.id}`,
        title: `Verify new supplier: ${d.company} (${d.country})`,
        reason: `${d.company} registered as a ${d.kind.replace(/_/g, ' ')} supplier (${d.website || 'no website'}; ${u.email}). Unverified suppliers cannot see RFQs or quote.`,
        recommended: 'Check the website, business address and contact, then press Verify (with a note of what you checked) or Reject in Admin → Procurement → Suppliers.' });
      // Owner 23 Dec (coordinator): tell the owner at once that a business waits for Verify (the page and quoting start after it).
      const owner = (process.env.OWNER_REPORT_EMAIL ?? process.env.ADMIN_BOOTSTRAP_EMAIL ?? '').trim();
      if (owner && smtpConfig(process.env)) await sendMail(this.db, process.env, { kind: 'owner_alert', to: owner, relatedId: `supplier-verify:${row.id}`,
        subject: `New business to verify: ${d.company} (${d.country})`.slice(0, 150),
        text: `**${d.company}** (${d.country}) registered as a ${d.kind.replace(/_/g, ' ')}.\n\nWebsite: ${d.website || 'none given'}\nSells: ${d.categories.join(', ') || 'not stated'}\nBuys: ${d.buys.join(', ') || 'not stated'}\nPublic page: ${d.publicPage ? 'yes, after you verify' : 'not wanted'}\n\nCheck the website and business details, then press Verify or Reject in Admin → Procurement → Suppliers. Until then it cannot quote and its page stays hidden. It gets its first buyer matches by email within the hour either way.` });
      // Owner 19 Dec 2026: confirm the registration by email (from the site's own address, info@).
      if (smtpConfig(process.env)) await sendMail(this.db, process.env, { kind: 'supplier_notice', to: u.email, relatedId: row.id,
        subject: `${brand()}: thank you for registering ${d.company}`,
        text: `Thank you for registering ${d.company} as a supplier on ${brand()}.\n\nWe will verify your company (website, business address and contact) and get back to you by email. Meanwhile you can sign in at ${site()}/supplier to accept the supplier terms and upload your catalogue (CSV, Excel or PDF).\n\nOnce verified, you will see business requests for quotation (RFQs) that match what you sell and can send quotes. Registering, listing and quoting are free.\n\n${brand()}\n${site()}` }).catch(() => null);
    }
    return { id: row.id, status: row.status };
  }

  @Put('supplier/catalog') @HttpCode(200) @Throttle(FORM_LIMIT)
  async uploadCatalog(@Body() body: unknown, @Req() req: Request) {
    const { s } = await this.supplier(req);
    if (['rejected', 'suspended', 'removed'].includes(s.status)) throw new ForbiddenException('This supplier account cannot upload.');
    const p = z.object({ csv: z.string().min(1).max(95_000) }).safeParse(body);
    if (!p.success) throw new BadRequestException('Paste or choose a CSV file (up to about 90 KB; split bigger files).');
    const { rows, errors } = parseCatalog(p.data.csv);
    if (errors.length) return { saved: 0, errors };
    await saveCatalog(this.db, s.id, rows);
    // Item 10: if the owner switched shop listing on for this supplier, the shop follows the new catalogue (cost, stock, items).
    const shop = s.shop_listing === 'on' ? await syncSupplierShop(this.db, s.id) : null;
    return { saved: rows.length, errors: [], shop };
  }

  /**
   * Owner 18 Dec 2026: a catalogue sent as PDF or old Excel (.xls). We do not parse these automatically: the file is kept for
   * the BuySense team, who add the items by hand and tell the supplier. The browser sends raw bytes (max 5 MB) with ?name=.
   * (.xlsx and CSV are read in the browser and sent to PUT supplier/catalog as rows.)
   */
  @Put('supplier/catalog/file') @HttpCode(201) @Throttle(FORM_LIMIT)
  async uploadCatalogFile(@Query('name') name: string | undefined, @Req() req: Request) {
    const { s } = await this.supplier(req);
    if (['rejected', 'suspended', 'removed'].includes(s.status)) throw new ForbiddenException('This supplier account cannot upload.');
    const f = checkCatalogFile(req.body, String(req.headers['content-type'] ?? ''), name);
    const waiting = (await this.db.query(`SELECT count(*)::int n FROM supplier_catalog_files WHERE supplier_id=$1 AND status='received'`, [s.id])).rows[0].n;
    if (waiting >= 10) throw new BadRequestException('We already have 10 of your files waiting to be added. Please wait until we have added them.');
    const r = await this.db.query(`INSERT INTO supplier_catalog_files (supplier_id, file_name, content_type, size_bytes, bytes) VALUES ($1,$2,$3,$4,$5) RETURNING id, created_at`,
      [s.id, f.name, f.type, f.bytes.length, f.bytes]);
    await ownerAction(this.db, { kind: 'other', service: 'suppliers', dedupeKey: `supplier-catalog-file-${r.rows[0].id}`,
      title: `Add catalogue from ${f.type === 'application/pdf' ? 'PDF' : 'Excel'}: ${s.company}`,
      reason: `${s.company} sent "${f.name}" (${Math.ceil(f.bytes.length / 1024)} KB). It is not read automatically.`,
      recommended: 'Admin → Procurement → Catalogue files: download it, add the items (CSV upload), then mark it added or rejected with a note.' });
    return { id: r.rows[0].id, name: f.name, receivedAt: r.rows[0].created_at };
  }

  @Get('supplier/catalog/files')
  async catalogFiles(@Req() req: Request) {
    const { s } = await this.supplier(req);
    return (await this.db.query(`SELECT id, file_name, content_type, size_bytes, status, status_note, created_at, decided_at FROM supplier_catalog_files WHERE supplier_id=$1 ORDER BY created_at DESC LIMIT 20`, [s.id])).rows;
  }

  /**
   * D19k: a supplier links the price list on their own website (CSV, same columns as the upload).
   * We read it now and then once a day, so prices, MOQ and stock stay current for RFQ answers.
   * Only public https links; private addresses and HTML pages are refused. null removes the link.
   */
  @Put('supplier/catalog/link') @HttpCode(200) @Throttle(FORM_LIMIT)
  async setCatalogLink(@Body() body: unknown, @Req() req: Request) {
    const { u, s } = await this.supplier(req);
    if (['rejected', 'suspended', 'removed'].includes(s.status)) throw new ForbiddenException('This supplier account cannot add a catalogue link.');
    const p = z.object({ url: z.string().trim().max(500).nullable() }).safeParse(body);
    if (!p.success) throw new BadRequestException('Enter the https link to your CSV price list.');
    const url = p.data.url || null;
    if (url) {
      const bad = await checkFeedUrl(url);
      if (bad) throw new BadRequestException(bad);
    }
    await this.db.query(`UPDATE supplier_accounts SET catalog_feed_url=$2, catalog_feed_synced_at=NULL, catalog_feed_result=NULL, updated_at=now() WHERE id=$1`, [s.id, url]);
    await audit(this.db, u.id, url ? 'supplier_catalog_link_set' : 'supplier_catalog_link_removed', 'supplier_account', s.id, { url }, req.ip);
    if (!url) return { ok: true, url: null, result: null };
    const result = await syncCatalogFeed(this.db, s.id, url);
    return { ok: result.ok, url, result };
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

  /**
   * Public business pages (owner 23 Dec): verified businesses that switched their page on. Only public facts: name, type,
   * country, what it sells and buys, where it ships, its description and catalogue item titles. Never the contact name, email,
   * phone or website (owner 31 Dec: private deals go through BuySense, so a quote request is the only contact on our pages).
   */
  @Get('companies')
  async companies(@Query('q') q?: string, @Query('country') country?: string) {
    const words = String(q ?? '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3).slice(0, 6);
    const cc = /^[A-Za-z]{2}$/.test(String(country ?? '')) ? String(country).toUpperCase() : null;
    const rows = (await this.db.query(`SELECT page_slug slug, company, kind, country_code, categories, buys FROM supplier_accounts
        WHERE status='verified' AND public_page AND page_slug IS NOT NULL AND ($1::char(2) IS NULL OR country_code=$1)
          AND ($2 = '' OR to_tsvector('simple', company || ' ' || array_to_string(categories,' ') || ' ' || array_to_string(buys,' ') || ' ' || coalesce(description,'')) @@ to_tsquery('simple', $2))
        ORDER BY decided_at DESC NULLS LAST, company LIMIT 500`, [cc, words.map((w) => `${w}:*`).join(' & ')])).rows;
    return { companies: rows };
  }

  /**
   * D22g: honest count for /supplier. Requests only (confirmed business RFQs, public tenders open 3+ more days, "asked now"
   * buyer leads not already counted as a tender), last 30 days, same rules as the worker's openDemand. Buying signs (contracts won) are never counted.
   */
  @Get('supplier/open-requests')
  async openRequests() {
    const r = (await this.db.query(`SELECT
        (SELECT count(*) FROM shopping_requests WHERE kind='business' AND archived_at IS NULL AND confirmed_at IS NOT NULL AND expires_at > now() AND created_at > now() - interval '30 days' AND ${notTestRequestSql()}) rfqs,
        (SELECT count(*) FROM open_tenders WHERE status <> 'skipped' AND closes_at > now() + interval '3 days' AND created_at > now() - interval '30 days') tenders,
        (SELECT count(*) FROM buyer_prospects WHERE need_level='asked' AND need_product IS NOT NULL AND status <> 'not_suitable' AND tender_id IS NULL
          AND coalesce(need_seen_on, created_at::date) > now() - interval '30 days') asked`)).rows[0];
    const rfqs = Number(r.rfqs), tenders = Number(r.tenders), asked = Number(r.asked);
    return { rfqs, tenders, asked, total: rfqs + tenders + asked };
  }

  @Get('companies/:slug')
  async company(@Param('slug') slug: string, @Query('items') all?: string) {
    if (!/^[a-z0-9-]{3,80}$/.test(slug)) throw new NotFoundException();
    const c = (await this.db.query(`SELECT id, page_slug slug, company, kind, country_code, categories, buys, ships_to, description, decided_at verified_at, updated_at
        FROM supplier_accounts WHERE page_slug=$1 AND status='verified' AND public_page`, [slug])).rows[0];
    if (!c) throw new NotFoundException();
    // The printable catalogue (31 Dec) asks for ?items=all: names only, as the business agreed; never a price.
    const items = (await this.db.query(`SELECT title FROM supplier_catalog_items WHERE supplier_id=$1 ORDER BY updated_at DESC, sku LIMIT $2`, [c.id, all === 'all' ? 1000 : 30])).rows.map((r) => withoutContacts(r.title)).filter(Boolean);
    const { id: _id, ...pub } = c;
    return { ...pub, description: pub.description ? withoutContacts(pub.description) || null : null, items };
  }

  /** The business's free public page: on/off (its consent) and what it buys. Shown only once the company is verified. */
  @Put('supplier/page') @HttpCode(200) @Throttle(FORM_LIMIT)
  async setPage(@Body() body: unknown, @Req() req: Request) {
    const { s } = await this.supplier(req);
    const p = z.object({ on: z.boolean(), buys: z.array(z.string().trim().min(1).max(60)).max(20).optional() }).safeParse(body);
    if (!p.success) throw new BadRequestException();
    const r = (await this.db.query(`UPDATE supplier_accounts SET public_page=$2, buys=coalesce($3, buys), page_slug=coalesce(page_slug, $4), updated_at=now() WHERE id=$1 RETURNING page_slug, public_page, buys`,
      [s.id, p.data.on, p.data.buys ?? null, pageSlug(s.company, s.id)])).rows[0];
    return { ok: true, publicPage: r.public_page, slug: r.page_slug, buys: r.buys };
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
    const rows = (await this.db.query(`SELECT r.id, r.request_text, r.details, r.company, r.quantity, r.needed_by, r.country_code, r.created_at, r.expires_at,
        r.rfq_fee_rate::float fee_rate, q.fee_rate_shown::float quote_fee_rate, q.id quote_id, q.status quote_status, q.unit_price::float quote_unit_price, q.currency_code quote_currency
      FROM shopping_requests r LEFT JOIN rfq_quotes q ON q.request_id=r.id AND q.supplier_id=$1
      WHERE r.kind='business' AND r.active AND r.confirmed_at IS NOT NULL AND r.expires_at > now()
        AND ${notTestRequestSql('r.')}
        AND (cardinality($2::text[]) = 0 OR r.country_code IS NULL OR r.country_code = ANY($2::text[]) OR r.supplier_id = $1)
      ORDER BY (r.supplier_id IS NOT DISTINCT FROM $1) DESC, r.created_at DESC LIMIT 100`, [s.id, s.ships_to])).rows;
    // Owner 31 Dec 2026: what the buyer typed may name them; the supplier reads it without contact details.
    return rows.map(({ company, ...r }) => ({ ...r, request_text: hideContacts(r.request_text, company), details: r.details ? hideContacts(r.details, company) : r.details }));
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
    const r = (await this.db.query(`SELECT id, email, request_text, quantity, stop_token, rfq_fee_rate FROM shopping_requests
      WHERE id=$1 AND kind='business' AND active AND confirmed_at IS NOT NULL AND expires_at > now()`, [id])).rows[0];
    if (!r) throw new NotFoundException('This RFQ is closed.');
    // Terms 2026-12-18+: the supplier quotes against the fee BuySense stated on this request; it is kept on the quote.
    const perRequest = rfqFeePerRequest(s, termsToday());
    if (perRequest && r.rfq_fee_rate == null) throw new BadRequestException('BuySense has not stated its fee for this request yet. You can quote as soon as it is shown here.');
    const feeShown = perRequest ? r.rfq_fee_rate : null;
    const existing = (await this.db.query(`SELECT status FROM rfq_quotes WHERE request_id=$1 AND supplier_id=$2`, [id, s.id])).rows[0];
    if (existing && existing.status !== 'submitted' && existing.status !== 'withdrawn') throw new BadRequestException(`Your quote is already ${existing.status}.`);
    const q = (await this.db.query(`INSERT INTO rfq_quotes (request_id, supplier_id, unit_price, quantity, currency_code, shipping, tax, fees, lead_days, valid_until, notes, fee_rate_shown)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      ON CONFLICT (request_id, supplier_id) DO UPDATE SET unit_price=EXCLUDED.unit_price, quantity=EXCLUDED.quantity, currency_code=EXCLUDED.currency_code,
        shipping=EXCLUDED.shipping, tax=EXCLUDED.tax, fees=EXCLUDED.fees, lead_days=EXCLUDED.lead_days, valid_until=EXCLUDED.valid_until, notes=EXCLUDED.notes,
        fee_rate_shown=coalesce(LEAST(rfq_quotes.fee_rate_shown, EXCLUDED.fee_rate_shown), EXCLUDED.fee_rate_shown), status='submitted', updated_at=now(),
        our_approved_at=NULL, our_approved_by=NULL
      RETURNING id, (xmax = 0) created, fee_rate_shown::float`, [id, s.id, d.unitPrice, d.quantity, d.currency, d.shipping, d.tax, d.fees, d.leadDays, d.validUntil, d.notes || null, feeShown])).rows[0];
    // Owner 31 Dec 2026 (1:22 PM): private requests get only BuySense's own quotation, after the owner approves our price.
    // So nothing goes to the buyer here: the quote waits in Admin > Procurement > "Supplier quotes waiting for your price".
    await ownerAction(this.db, { kind: 'authorisation', service: 'rfq', dedupeKey: `rfq-our-price-${q.id}-${d.unitPrice}-${d.quantity}-${d.leadDays}`,
      title: `Set our price: supplier quote on "${String(r.request_text).slice(0, 60)}" (${d.quantity} × ${d.unitPrice.toFixed(2)} ${d.currency})`,
      reason: `${s.company} quoted ${d.quantity} × ${d.unitPrice.toFixed(2)} ${d.currency}, lead ${d.leadDays} days, valid until ${d.validUntil}. The buyer sees nothing until you approve BuySense's price.`,
      recommended: 'Admin > Procurement > Supplier quotes waiting for your price: enter our price (supplier price + our margin) and approve, or leave it.' });
    return { id: q.id, status: 'submitted', feeRate: q.fee_rate_shown };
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
      // Owner 31 Dec 2026: the buyer sees only BuySense's own quotation, once the owner has approved our price. Never the
      // supplier's name, contact, site, country, own price or notes (their notes stay in Admin).
      const quotes = (await this.db.query(`SELECT q.id, q.status, q.our_unit_price::float unit_price, q.quantity, q.currency_code, coalesce(q.our_shipping,0)::float shipping,
          coalesce(q.our_tax,0)::float tax, coalesce(q.our_fees,0)::float fees, q.our_lead_days lead_days, q.our_valid_until valid_until, q.our_note notes
        FROM rfq_quotes q JOIN supplier_accounts s ON s.id=q.supplier_id
        WHERE q.request_id=$1 AND q.status IN ('submitted','accepted') AND s.status='verified' AND q.our_approved_at IS NOT NULL ORDER BY q.our_approved_at`, [r.id])).rows;
      const days = r.needed_by ? Math.max(0, Math.ceil((new Date(r.needed_by).getTime() - Date.now()) / 86400_000)) : undefined;
      const parsed: ParsedQuote[] = quotes.map((q, i) => ({ supplier: `BuySense quotation ${letter(i)}`, currency: q.currency_code, unitPrice: q.unit_price, quantity: q.quantity,
        shipping: q.shipping, tax: q.tax, otherFees: q.fees, deliveryDays: q.lead_days, warrantyMonths: null, paymentTerms: null,
        validUntil: new Date(q.valid_until).toISOString().slice(0, 10), notes: q.notes }));
      const comparison = parsed.length ? compareQuotes(parsed, { quantity: r.quantity ?? undefined, neededWithinDays: days }) : null;
      out.push({ ...r, quotes: quotes.map((q, i) => ({ id: q.id, label: `BuySense quotation ${letter(i)}`, status: q.status, shipsFrom: null, company: null,
        unitPrice: q.unit_price, quantity: q.quantity, currency: q.currency_code,
        shipping: q.shipping, tax: q.tax, fees: q.fees, leadDays: q.lead_days, validUntil: q.valid_until, notes: q.notes })), comparison });
    }
    return out;
  }

  /** Buyer asks to proceed with one quote. Not a purchase: the owner confirms with the supplier and sends a PayPal request. */
  @Post('account/rfqs/:rid/quotes/:qid/proceed') @HttpCode(200) @Throttle(FORM_LIMIT)
  async proceed(@Param('rid') rid: string, @Param('qid') qid: string, @Req() req: Request) {
    if (!Uuid.safeParse(rid).success || !Uuid.safeParse(qid).success) throw new BadRequestException();
    const u = await this.user(req);
    const q = (await this.db.query(`SELECT q.*, r.company buyer_company, s.company, s.status supplier_status, s.terms_version, s.terms_accepted_at, s.rfq_rate, s.business_rate, s.rate_agreement_ref,
      su.email supplier_email, r.request_text, r.email buyer_email
      FROM rfq_quotes q JOIN supplier_accounts s ON s.id=q.supplier_id JOIN users su ON su.id=s.user_id JOIN shopping_requests r ON r.id=q.request_id
      WHERE q.id=$1 AND q.request_id=$2 AND r.kind='business' AND lower(r.email::text)=lower($3)`, [qid, rid, u.email])).rows[0];
    if (!q || q.supplier_status !== 'verified') throw new NotFoundException();
    if (q.status !== 'submitted') throw new BadRequestException(`This quote is ${q.status}.`);
    if (!q.our_approved_at) throw new NotFoundException(); // owner 31 Dec 2026: never on a supplier price the owner hasn't approved
    if (new Date(q.our_valid_until ?? q.valid_until).getTime() + 86400_000 < Date.now()) throw new BadRequestException('This quotation has expired.');
    const total = Number(q.unit_price) * q.quantity + Number(q.shipping) + Number(q.tax) + Number(q.fees);
    const ourTotal = Number(q.our_unit_price) * q.quantity + Number(q.our_shipping ?? 0) + Number(q.our_tax ?? 0) + Number(q.our_fees ?? 0);
    // The one commission this order would carry under the supplier's accepted terms (basis excludes tax and shipping).
    // Recorded as expected only: not revenue until paid, delivered and past the 30-day return window.
    const agreement = supplierFeeAgreement(q, 'rfq', { rate: q.fee_rate_shown, requestId: rid });
    const fee = transactionFee({ amount: Number(q.unit_price) * q.quantity + Number(q.fees), currency: q.currency_code, origin: 'rfq', agreements: agreement ? [agreement] : [] });
    await this.db.query(`UPDATE rfq_quotes SET status='accepted', decided_at=now(), updated_at=now(),
      commission_kind=$2, commission_rate=$3, commission_amount=$4, commission_ref=$5 WHERE id=$1`,
      [qid, fee.kind, fee.kind ? fee.rate : null, fee.kind ? fee.fee : null, agreement?.agreementRef ?? null]);
    await this.db.query(`UPDATE shopping_requests SET active=false WHERE id=$1`, [rid]);
    await ownerAction(this.db, { kind: 'agreement', service: 'rfq', dedupeKey: `rfq-proceed-${qid}`,
      title: `Buyer wants to proceed: ${q.quantity} × ${String(q.request_text).slice(0, 60)} at our ${ourTotal.toFixed(2)} ${q.currency_code} (supplier ${q.company} ${total.toFixed(2)})`,
      reason: `Buyer ${u.email} accepted our quotation (unit ${Number(q.our_unit_price).toFixed(2)}, total ${ourTotal.toFixed(2)} ${q.currency_code}; our margin ${(ourTotal - total).toFixed(2)}), which is based on ${q.company}'s quote (unit ${Number(q.unit_price).toFixed(2)}, total ${total.toFixed(2)} ${q.currency_code}, lead ${q.lead_days} days). Expected commission: ${fee.kind ? `${(fee.rate * 100).toFixed(2)}% of ${fee.basis.toFixed(2)} = ${fee.fee.toFixed(2)} ${q.currency_code} (${fee.reason}), due 30 days after delivery` : `none (${fee.reason})`}. Nothing has been charged or ordered.`,
      recommended: `Confirm stock, terms and your commission with ${q.company} (${q.supplier_email}), then send the buyer a PayPal payment request for our total (${ourTotal.toFixed(2)} ${q.currency_code}). Never give either side the other's name or contact before the order is final and both agreed to our terms in writing. Pay the supplier only after the buyer has paid.` });
    if (smtpConfig(process.env)) {
      await sendMail(this.db, process.env, { kind: 'supplier_notice', to: q.supplier_email, relatedId: qid,
        subject: `${brand()}: a buyer chose your quote`,
        text: `Good news: the buyer for "${hideContacts(q.request_text, q.buyer_company)}" chose your quote (${q.quantity} × ${Number(q.unit_price).toFixed(2)} ${q.currency_code}, total ${total.toFixed(2)} ${q.currency_code}).\n\nThis is not an order yet. Our team will contact you to confirm stock and terms before the buyer pays. Please don't ship anything until we confirm in writing.\n\n${brand()}` });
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
        s.created_at, s.decided_at, u.email, s.terms_version, s.terms_accepted_at, s.rfq_rate::float, s.business_rate::float, s.rate_agreement_ref, s.shop_listing, s.shop_agreement_note, s.shop_agreement_at, s.shop_synced_at, s.shop_sync_result, s.catalog_feed_url, s.catalog_feed_synced_at, s.catalog_feed_result,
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
  /** Open business RFQs with BuySense's stated fee (terms 2026-12-18+: suppliers on that version quote only once a fee is stated). */
  @Get('procurement/rfqs')
  async rfqs() {
    return (await this.db.query(`SELECT r.id, r.request_text, r.quantity, r.country_code, r.needed_by, r.created_at, r.expires_at, r.rfq_fee_rate::float fee_rate, r.rfq_fee_set_at,
        (SELECT count(*)::int FROM rfq_quotes q WHERE q.request_id=r.id AND q.status IN ('submitted','accepted')) quotes,
        (SELECT a.options FROM rfq_first_answers a WHERE a.request_id=r.id) found -- suppliers found for it: names for our team only (owner 31 Dec)
      FROM shopping_requests r WHERE r.kind='business' AND r.active AND r.confirmed_at IS NOT NULL AND r.expires_at > now()
      ORDER BY (r.rfq_fee_rate IS NULL) DESC, r.created_at DESC LIMIT 100`)).rows;
  }

  /**
   * Owner 18 Dec 2026: state BuySense's fee on one RFQ (percent of order value excl. tax and shipping, 0.5-10%). Quotes already
   * sent keep the fee they were made under (it is never added or raised after quoting); a lower fee also applies to them.
   */
  @Put('procurement/rfqs/:id/fee') @HttpCode(200)
  async setRfqFee(@Param('id') id: string, @Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    if (!Uuid.safeParse(id).success) throw new BadRequestException();
    const p = z.object({ percent: z.number().nullable() }).safeParse(body ?? {});
    if (!p.success) throw new BadRequestException('Give the fee as a percentage, e.g. 2.5, or null to clear it.');
    const rate = p.data.percent == null ? null : Math.round(p.data.percent * 1000) / 100000;
    if (rate != null && !(rate >= RFQ_FEE_LIMITS.min && rate <= RFQ_FEE_LIMITS.max))
      throw new BadRequestException(`The fee must be between ${RFQ_FEE_LIMITS.min * 100}% and ${RFQ_FEE_LIMITS.max * 100}%.`);
    const r = (await this.db.query(`SELECT id, rfq_fee_rate::float fee FROM shopping_requests WHERE id=$1 AND kind='business'`, [id])).rows[0];
    if (!r) throw new NotFoundException();
    const quoted = (await this.db.query(`SELECT count(*)::int n FROM rfq_quotes WHERE request_id=$1 AND fee_rate_shown IS NOT NULL AND status IN ('submitted','accepted')`, [id])).rows[0].n;
    if (quoted && (rate == null || (r.fee != null && rate > r.fee))) throw new BadRequestException('Suppliers have already quoted against the current fee: it can only be lowered now.');
    await this.db.query(`UPDATE shopping_requests SET rfq_fee_rate=$2, rfq_fee_set_at=now(), rfq_fee_set_by=$3 WHERE id=$1`, [id, rate, req.user.id]);
    if (rate != null && quoted) await this.db.query(`UPDATE rfq_quotes SET fee_rate_shown=$2 WHERE request_id=$1 AND fee_rate_shown > $2 AND status='submitted'`, [id, rate]);
    await audit(this.db, req.user.id, 'rfq_fee_set', 'shopping_request', id, { from: r.fee, to: rate }, req.ip);
    return { ok: true, feeRate: rate };
  }

  /** Catalogue files (PDF / .xls) suppliers sent for the team to add by hand. */
  @Get('procurement/catalog-files')
  async catalogFiles() {
    return (await this.db.query(`SELECT f.id, f.file_name, f.content_type, f.size_bytes, f.status, f.status_note, f.created_at, f.decided_at, s.company, s.id supplier_id
      FROM supplier_catalog_files f JOIN supplier_accounts s ON s.id=f.supplier_id ORDER BY (f.status='received') DESC, f.created_at DESC LIMIT 100`)).rows;
  }

  @Get('procurement/catalog-files/:id/download')
  async downloadCatalogFile(@Param('id') id: string, @Res() res: Response) {
    if (!Uuid.safeParse(id).success) throw new BadRequestException();
    const f = (await this.db.query(`SELECT file_name, content_type, bytes FROM supplier_catalog_files WHERE id=$1`, [id])).rows[0];
    if (!f) throw new NotFoundException();
    // Always a download (never shown inline), with a plain ASCII file name.
    res.setHeader('Content-Type', f.content_type);
    res.setHeader('Content-Disposition', `attachment; filename="${String(f.file_name).replace(/[^A-Za-z0-9._ -]/g, '_')}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(f.bytes);
  }

  @Put('procurement/catalog-files/:id') @HttpCode(200)
  async decideCatalogFile(@Param('id') id: string, @Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    if (!Uuid.safeParse(id).success) throw new BadRequestException();
    const p = z.object({ status: z.enum(['added', 'rejected']), note: z.string().trim().max(500).optional() }).safeParse(body ?? {});
    if (!p.success) throw new BadRequestException('Choose added or rejected.');
    const r = await this.db.query(`UPDATE supplier_catalog_files SET status=$2, status_note=$3, decided_at=now() WHERE id=$1 RETURNING id`, [id, p.data.status, p.data.note || null]);
    if (!r.rowCount) throw new NotFoundException();
    await this.db.query(`UPDATE owner_actions SET status='done', resolved_at=now() WHERE dedupe_key=$1 AND status IN ('open','in_progress')`, [`supplier-catalog-file-${id}`]);
    await audit(this.db, req.user.id, `catalog_file_${p.data.status}`, 'supplier_catalog_file', id, { note: p.data.note ?? null }, req.ip);
    return { ok: true };
  }

  /**
   * Owner 24 Dec 2026 ("business rfq which is of no use we can delete them"): every business RFQ of the last 90 days, confirmed
   * or not, with what is attached. Spam, tests and dead requests with nothing attached can be deleted for good; one with a
   * supplier quote, our own quote or an order is archived instead (closed and kept), because those are business records.
   */
  @Get('procurement/rfqs/manage')
  async manageRfqs() {
    return (await this.db.query(`SELECT r.id, r.request_text, r.quantity, r.company, r.country_code, r.created_at, r.confirmed_at IS NOT NULL confirmed, r.active, r.expires_at,
        (SELECT count(*)::int FROM rfq_quotes q WHERE q.request_id=r.id) supplier_quotes,
        (SELECT count(*)::int FROM rfq_quotes q WHERE q.request_id=r.id AND q.status='accepted') orders,
        (SELECT count(*)::int FROM business_quotes q WHERE q.request_id=r.id) our_quotes
      FROM shopping_requests r WHERE r.kind='business' AND r.archived_at IS NULL AND r.created_at > now() - interval '90 days'
      ORDER BY r.created_at DESC LIMIT 200`)).rows;
  }

  /** Owner 31 Dec 2026: supplier quotes on private requests wait here until the owner sets and approves BuySense's price. */
  @Get('procurement/rfq-quotes/waiting')
  async quotesWaiting() {
    return (await this.db.query(`SELECT q.id, q.request_id, q.unit_price::float unit_price, q.quantity, q.currency_code, q.shipping::float shipping, q.tax::float tax, q.fees::float fees,
        q.lead_days, q.valid_until, q.notes, q.created_at, q.updated_at, q.our_unit_price::float our_unit_price, q.our_approved_at,
        s.company, s.country_code supplier_country, r.request_text, r.company buyer_company, r.country_code buyer_country, r.email buyer_email
      FROM rfq_quotes q JOIN supplier_accounts s ON s.id=q.supplier_id JOIN shopping_requests r ON r.id=q.request_id
      WHERE q.status='submitted' AND NOT q.is_synthetic AND s.status='verified' AND r.kind='business' AND r.active
      ORDER BY (q.our_approved_at IS NULL) DESC, q.created_at LIMIT 100`)).rows;
  }

  /** The owner's price for one supplier quote. Only after this does the buyer see (and get an email about) our quotation. */
  @Post('procurement/rfq-quotes/:id/our-price') @HttpCode(200)
  async approveOurPrice(@Param('id') id: string, @Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    if (!Uuid.safeParse(id).success) throw new BadRequestException();
    const p = OurPrice.safeParse(body ?? {});
    if (!p.success) throw new BadRequestException(p.error.issues[0]?.message ?? 'Please check our price.');
    const d = p.data;
    const q = (await this.db.query(`SELECT q.*, r.email buyer_email, r.request_text, r.company buyer_company, r.stop_token, s.status supplier_status
      FROM rfq_quotes q JOIN shopping_requests r ON r.id=q.request_id JOIN supplier_accounts s ON s.id=q.supplier_id
      WHERE q.id=$1 AND r.kind='business' AND r.active`, [id])).rows[0];
    if (!q || q.supplier_status !== 'verified') throw new NotFoundException();
    if (q.status !== 'submitted') throw new BadRequestException(`This quote is ${q.status}.`);
    if (d.unitPrice < Number(q.unit_price)) throw new BadRequestException(`Our unit price is below the supplier's (${Number(q.unit_price).toFixed(2)} ${q.currency_code}).`);
    const today = new Date().toISOString().slice(0, 10);
    const validUntil = d.validUntil ?? new Date(q.valid_until).toISOString().slice(0, 10);
    if (validUntil < today) throw new BadRequestException('"Valid until" must be today or later.');
    const shipping = d.shipping ?? Number(q.shipping), tax = d.tax ?? Number(q.tax), fees = d.fees ?? Number(q.fees), lead = d.leadDays ?? q.lead_days;
    const first = !q.our_approved_at;
    await this.db.query(`UPDATE rfq_quotes SET our_unit_price=$2, our_shipping=$3, our_tax=$4, our_fees=$5, our_lead_days=$6, our_valid_until=$7, our_note=$8,
        our_approved_at=now(), our_approved_by=$9, updated_at=now() WHERE id=$1 AND status='submitted'`,
      [id, d.unitPrice, shipping, tax, fees, lead, validUntil, d.note || null, req.user.email]);
    await audit(this.db, req.user.id, 'rfq_our_price_approved', 'rfq_quote', id,
      { supplierUnit: Number(q.unit_price), ourUnit: d.unitPrice, shipping, tax, fees, leadDays: lead, validUntil }, req.ip);
    const total = d.unitPrice * q.quantity + shipping + tax + fees;
    if (first && smtpConfig(process.env)) {
      await sendMail(this.db, process.env, { kind: 'rfq_quote', to: q.buyer_email, relatedId: id,
        subject: `Your quotation from ${brand()}: ${hideContacts(String(q.request_text), q.buyer_company).slice(0, 60)}`,
        text: `We have a quotation for your request "${hideContacts(String(q.request_text), q.buyer_company)}":\n\n${q.quantity} × ${d.unitPrice.toFixed(2)} ${q.currency_code}, total ${total.toFixed(2)} ${q.currency_code} (shipping, tax and fees included), delivery in about ${lead} days, valid until ${validUntil}.\n\nSee it and compare: ${site()}/account/rfqs\n(Sign in with the email this request was sent from.)\n\nNothing is ordered or charged unless you choose to proceed and then pay a PayPal request from us.\n\nStop emails about this request: ${site()}/api/requests/stop?token=${q.stop_token}\n\n${brand()}` });
    }
    return { ok: true, total, emailed: first };
  }

  @Post('procurement/rfqs/:id/delete') @HttpCode(200)
  async deleteRfq(@Param('id') id: string, @Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    if (!Uuid.safeParse(id).success) throw new BadRequestException();
    const p = z.object({ confirm: z.literal('DELETE'), reason: z.string().trim().min(3).max(300) }).safeParse(body ?? {});
    if (!p.success) throw new BadRequestException('Confirm with "DELETE" and give a short reason (e.g. spam, test).');
    const r = (await this.db.query(`SELECT r.id, (SELECT count(*)::int FROM rfq_quotes q WHERE q.request_id=r.id) + (SELECT count(*)::int FROM business_quotes q WHERE q.request_id=r.id) attached
      FROM shopping_requests r WHERE r.id=$1 AND r.kind='business'`, [id])).rows[0];
    if (!r) throw new NotFoundException();
    if (r.attached > 0) throw new BadRequestException('This request has quotes or an order, so it is kept as a record. Archive it instead.');
    await this.db.query(`DELETE FROM shopping_requests WHERE id=$1 AND kind='business'`, [id]);
    await audit(this.db, req.user.id, 'rfq_deleted', 'shopping_request', id, { reason: p.data.reason }, req.ip);
    return { ok: true, deleted: true };
  }

  @Post('procurement/rfqs/:id/archive') @HttpCode(200)
  async archiveRfq(@Param('id') id: string, @Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    if (!Uuid.safeParse(id).success) throw new BadRequestException();
    const p = z.object({ reason: z.string().trim().min(3).max(300) }).safeParse(body ?? {});
    if (!p.success) throw new BadRequestException('Give a short reason for archiving.');
    const r = await this.db.query(`UPDATE shopping_requests SET active=false, archived_at=now(), archived_note=$2 WHERE id=$1 AND kind='business' AND archived_at IS NULL RETURNING id`, [id, p.data.reason]);
    if (!r.rowCount) throw new NotFoundException();
    await this.db.query(`UPDATE rfq_quotes SET status='expired' WHERE request_id=$1 AND status='submitted'`, [id]);
    await audit(this.db, req.user.id, 'rfq_archived', 'shopping_request', id, { reason: p.data.reason }, req.ip);
    return { ok: true, archived: true };
  }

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
  /** Country agents (owner 22 Dec 16:10 UTC: one agent per country): last run, sectors covered, companies found, free source. */
  @Get('procurement/country-agents')
  async countryAgents() {
    return (await this.db.query(`SELECT a.country_code, a.free_source, a.last_run_at, a.last_added, a.companies_added, a.last_error, a.wd_done_at,
        a.last_paid_at, a.last_paid_sector, a.paid_searches, a.paid_added,
        coalesce(c.sectors, 0)::int sectors_covered, coalesce(c.found, 0)::int companies_found, coalesce(c.queued, 0)::int queued,
        coalesce(c.found_today, 0)::int found_today
      FROM country_agents a LEFT JOIN (SELECT country_code, count(DISTINCT lower(coalesce(segment, industry))) sectors,
          count(*) FILTER (WHERE status='found') found, count(*) FILTER (WHERE status='queued') queued,
          count(*) FILTER (WHERE status='found' AND checked_at >= date_trunc('day', now())) found_today
        FROM company_candidates GROUP BY country_code) c ON c.country_code = a.country_code
      ORDER BY coalesce(c.found, 0) DESC, a.country_code`)).rows;
  }

  /**
   * 25 Dec (Tracker and DIV, for the 6:45 PM reports): automatic emails split two ways, read only.
   * - byVersion: per audience and email version over `days` (default 7): sent, bounced, replied. Version = the campaign tag when
   *   the email has one, else the first words of the first email's subject ("Re: " removed), which tell the templates apart.
   *   Follow-ups count under the version of that prospect's first email. Bounced = the address was suppressed for a bounce after
   *   our email; replied = an inbound message logged for that prospect after our email.
   * - byCountryDay: emails sent per day (IST) and prospect country, buyers and suppliers apart.
   * Counts only, no addresses or names.
   */
  @Get('procurement/outreach/breakdown')
  async outreachBreakdown(@Query('days') daysQ?: string) {
    const days = Math.min(Math.max(Number(daysQ) || 7, 1), 30);
    const byVersion = (await this.db.query(`
      WITH sent AS (
        SELECT l.id, l.to_email, coalesce(l.sent_at, l.created_at) at, l.buyer_prospect_id, l.prospect_id,
               CASE WHEN l.buyer_prospect_id IS NOT NULL THEN 'buyer' ELSE 'supplier' END audience,
               coalesce(l.buyer_prospect_id, l.prospect_id) pid
          FROM outreach_log l WHERE l.direction='out' AND l.status='sent' AND l.sent_at > now() - make_interval(days => $1)),
      first AS (
        SELECT DISTINCT ON (coalesce(l.buyer_prospect_id, l.prospect_id)) coalesce(l.buyer_prospect_id, l.prospect_id) pid,
               coalesce(nullif(l.campaign, ''), array_to_string((regexp_split_to_array(regexp_replace(coalesce(l.subject, '?'), '^(Re|RE|Fwd):\\s*', ''), '\\s+'))[1:4], ' ')) version
          FROM outreach_log l WHERE l.direction='out' AND l.status='sent' AND coalesce(l.buyer_prospect_id, l.prospect_id) IN (SELECT pid FROM sent)
         ORDER BY coalesce(l.buyer_prospect_id, l.prospect_id), l.sent_at)
      SELECT s.audience, f.version, count(*)::int sent,
             count(DISTINCT s.pid) FILTER (WHERE s.step_first)::int first_emails,
             count(DISTINCT s.pid) FILTER (WHERE EXISTS (SELECT 1 FROM outreach_suppressions x WHERE x.email = s.to_email AND x.reason='bounce' AND x.created_at >= s.at))::int bounced,
             count(DISTINCT s.pid) FILTER (WHERE EXISTS (SELECT 1 FROM outreach_log i WHERE i.direction='in' AND coalesce(i.buyer_prospect_id, i.prospect_id) = s.pid AND i.created_at >= s.at))::int replied
        FROM (SELECT sent.*, NOT EXISTS (SELECT 1 FROM outreach_log e WHERE e.direction='out' AND e.status='sent' AND coalesce(e.buyer_prospect_id, e.prospect_id)=sent.pid AND e.sent_at < sent.at) step_first FROM sent) s
        JOIN first f ON f.pid = s.pid
       GROUP BY 1, 2 ORDER BY 1, 3 DESC`, [days])).rows;
    const byCountryDay = (await this.db.query(`
      SELECT to_char((l.sent_at AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM-DD') day_ist,
             CASE WHEN l.buyer_prospect_id IS NOT NULL THEN 'buyer' ELSE 'supplier' END audience,
             coalesce(b.country_code, p.country_code, '--') country, count(*)::int sent
        FROM outreach_log l LEFT JOIN buyer_prospects b ON b.id=l.buyer_prospect_id LEFT JOIN partner_prospects p ON p.id=l.prospect_id
       WHERE l.direction='out' AND l.status='sent' AND l.sent_at > now() - make_interval(days => $1)
       GROUP BY 1, 2, 3 ORDER BY 1 DESC, 2, 4 DESC`, [days])).rows;
    return { days, byVersion, byCountryDay, note: 'Read only. Bounced and replied count prospects, not emails. Version = campaign tag, else the first 4 words of the first email subject.' };
  }

  @Get('procurement/outreach')
  async outreach() {
    const settings = (await this.db.query(`SELECT value FROM system_settings WHERE key='supplier_outreach'`)).rows[0]?.value ?? null;
    const n = async (sql: string) => Number((await this.db.query(sql)).rows[0].n);
    // 23 Dec: the ramp-hold owner action says "Admin → Procurement shows the numbers"; it didn't. Same 7-day sums as the worker's
    // streamHealth (ramp.ts): bounces and complaints among addresses of that stream, over first and follow-up emails sent.
    const health = async (table: string, col: string) => {
      const h = (await this.db.query(`SELECT
          (SELECT count(*) FROM outreach_log WHERE direction='out' AND status='sent' AND ${col} IS NOT NULL AND sent_at > now() - interval '7 days')::int sent,
          (SELECT count(*) FROM outreach_suppressions x WHERE x.reason='bounce' AND x.created_at > now() - interval '7 days' AND EXISTS (SELECT 1 FROM ${table} b WHERE b.contact_email=x.email))::int bounces,
          (SELECT count(*) FROM outreach_suppressions x WHERE x.reason='complaint' AND x.created_at > now() - interval '7 days' AND EXISTS (SELECT 1 FROM ${table} b WHERE b.contact_email=x.email))::int complaints`)).rows[0];
      const byDomain = (await this.db.query(`SELECT split_part(x.email::text, '@', 2) domain, count(*)::int n FROM outreach_suppressions x
          WHERE x.reason='bounce' AND x.created_at > now() - interval '7 days' AND EXISTS (SELECT 1 FROM ${table} b WHERE b.contact_email=x.email) GROUP BY 1 ORDER BY 2 DESC LIMIT 10`)).rows;
      const bySource = (await this.db.query(`SELECT coalesce(b.discovered_by, '?') source, count(*)::int n FROM outreach_suppressions x JOIN ${table} b ON b.contact_email=x.email
          WHERE x.reason='bounce' AND x.created_at > now() - interval '7 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 10`)).rows;
      return { ...h, bounceRate: h.sent ? Math.round((h.bounces / h.sent) * 1000) / 10 : 0, byDomain, bySource };
    };
    return { settings, health: { buyers: await health('buyer_prospects', 'buyer_prospect_id'), suppliers: await health('partner_prospects', 'prospect_id') },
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
        // 23 Dec: posted buyer requirements (open tenders) by source and country, and what became of them.
        openTenders: (await this.db.query(`SELECT source, country_code, count(*)::int tenders, count(*) FILTER (WHERE status='prospect')::int leads,
            count(*) FILTER (WHERE status='new')::int waiting, count(*) FILTER (WHERE closes_at > now())::int open FROM open_tenders GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 100`)).rows,
        // Owner 23 Dec: leads by what proves their need, and how each half of the 50/50 first-email split is doing.
        byNeedLevel: (await this.db.query(`SELECT b.need_level level, count(*)::int leads,
            count(*) FILTER (WHERE b.status='prospect' AND b.contact_email IS NOT NULL)::int waiting,
            count(*) FILTER (WHERE b.created_at >= date_trunc('day', now()))::int found_today,
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM outreach_log o WHERE o.buyer_prospect_id=b.id AND o.direction='out' AND o.status='sent' AND o.step=0 AND o.sent_at >= date_trunc('day', now())))::int emailed_today,
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM outreach_log o WHERE o.buyer_prospect_id=b.id AND o.direction='out' AND o.status='sent' AND o.step=0))::int emailed,
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM outreach_log o WHERE o.buyer_prospect_id=b.id AND o.direction='in'))::int replied
          FROM buyer_prospects b GROUP BY 1 ORDER BY 1`)).rows,
        // Daily-tactic campaigns and their results (sends, replies, opt-outs, RFQs from the same company domain).
        campaigns: (await this.db.query(`SELECT value FROM system_settings WHERE key='buyer_campaigns'`)).rows[0]?.value ?? [],
        campaignStats: await buyerCampaignStats(this.db),
      },
      // Free company finder (owner 17 Dec 17:49 UTC): open company data + each company's own contact page.
      crawl: (await this.db.query(`SELECT count(*) FILTER (WHERE status='queued')::int queued, count(*) FILTER (WHERE status='found')::int found,
          count(*) FILTER (WHERE status='found' AND role='supplier')::int suppliers, count(*) FILTER (WHERE status='no_email')::int no_email,
          count(*) FILTER (WHERE status='blocked')::int blocked, count(DISTINCT country_code)::int countries FROM company_candidates`)).rows[0],
      // Where companies come from (Wikidata worldwide, SAM.gov US monthly) and the last SAM.gov import.
      crawlSources: (await this.db.query(`SELECT source, count(*)::int companies, count(*) FILTER (WHERE status='found')::int found FROM company_candidates GROUP BY 1 ORDER BY 2 DESC`)).rows,
      samImport: (await this.db.query(`SELECT value FROM system_settings WHERE key='sam_import'`)).rows[0]?.value ?? null };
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

  /**
   * Owner 23 Dec 09:02 UTC ("sales coordinators / agents in different countries"): add local sales agents, import consultants,
   * forwarders and trade representatives found by hand, each with the email published on its own website. They become partner
   * leads that A37 invites to the consultant programme inside the usual caps, country rules and opt-out. Never a list bought or
   * scraped from a directory: the page the email was read on must be on the agent's own site. Duplicates are skipped, including
   * anyone already emailed from info@ (owner outbox or outreach log) or who opted out.
   */
  @Post('procurement/partners/import') @HttpCode(200)
  async importPartners(@Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    const p = z.object({ rows: z.array(z.unknown()).min(1).max(200) }).safeParse(body);
    if (!p.success) throw new BadRequestException('Send rows: 1-200 agents.');
    const out = { added: 0, skipped: [] as { row: number; reason: string }[] };
    for (const [i, raw] of p.data.rows.entries()) {
      const r = partnerRow(raw);
      if ('error' in r) { out.skipped.push({ row: i + 1, reason: r.error }); continue; }
      const dup = (await this.db.query(`SELECT
          EXISTS (SELECT 1 FROM outreach_suppressions WHERE email=$1) opted_out,
          EXISTS (SELECT 1 FROM owner_outbox WHERE lower(to_email)=$1) OR EXISTS (SELECT 1 FROM outreach_log WHERE lower(to_email)=$1) emailed,
          EXISTS (SELECT 1 FROM buyer_prospects WHERE host=$2 OR lower(contact_email::text)=$1) OR EXISTS (SELECT 1 FROM partner_prospects WHERE host=$2) known`,
        [r.email, r.host])).rows[0];
      if (dup.opted_out) { out.skipped.push({ row: i + 1, reason: 'opted out earlier' }); continue; }
      if (dup.emailed) { out.skipped.push({ row: i + 1, reason: 'already emailed from info@' }); continue; }
      if (dup.known) { out.skipped.push({ row: i + 1, reason: 'company already in our lists' }); continue; }
      const ins = await this.db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, needs, contact_email, contact_source, discovered_by, audience, sells)
        VALUES ($1,$2,$3,$4,'sales agents and trade partners',$5,$6,$7,'admin-agent','channel_partner',$8) ON CONFLICT (host) DO NOTHING RETURNING id`,
        [r.name, r.website, r.host, r.country, r.needs, r.email, r.sourceUrl, r.does ? [r.does] : []]);
      if (ins.rowCount) out.added++; else out.skipped.push({ row: i + 1, reason: 'company already in our lists' });
    }
    await audit(this.db, req.user.id, 'partner_agents_import', 'buyer_prospects', undefined, { added: out.added, skipped: out.skipped.length }, req.ip);
    return out;
  }

  /**
   * Chain handover H4 ("PR B", 24 Dec): buyers the deal desk finds and emails BY HAND enter the system, so their needs count in
   * A60's report, in the demand topics and in supplier emails ("buyers are asking for X" only for a need the buyer stated, with
   * the page it was stated on), and a reply from them is matched by A18 like any other. They are NEVER emailed automatically:
   * discovered_by 'hand-found' is excluded from A37's first emails and follow-ups, their names are never shown to suppliers, and
   * they are not turned into supplier leads. A company we already had is marked as contacted (if the desk emailed it) instead of
   * being added twice. Imported text is untrusted: plain fields, length-capped, no links or markup in the need.
   */
  @Post('procurement/buyers/import') @HttpCode(200)
  async importHandFoundBuyers(@Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    const p = z.object({ rows: z.array(z.unknown()).min(1).max(200) }).safeParse(body);
    if (!p.success) throw new BadRequestException('Send rows: 1-200 buyers.');
    const out = { added: 0, updated: 0, asked: 0, skipped: [] as { row: number; reason: string }[] };
    const seen = new Set<string>();
    for (const [i, raw] of p.data.rows.entries()) {
      const r = handFoundBuyerRow(raw);
      if ('error' in r) { out.skipped.push({ row: i + 1, reason: r.error }); continue; }
      if (seen.has(r.host)) { out.skipped.push({ row: i + 1, reason: 'same company twice in this paste' }); continue; }
      seen.add(r.host);
      const optedOut = r.email ? Boolean((await this.db.query(`SELECT 1 FROM outreach_suppressions WHERE email=$1`, [r.email])).rowCount) : false;
      const status = optedOut ? 'not_suitable' : r.emailedOn ? 'contacted' : 'prospect';
      const existing = (await this.db.query(`SELECT id, status FROM buyer_prospects WHERE host=$1`, [r.host])).rows[0];
      if (existing) {
        // Never undo a reply, sign-up or opt-out; a plain prospect becomes contacted so A37 doesn't send it a first email too.
        await this.db.query(`UPDATE buyer_prospects SET
            status = CASE WHEN status='prospect' THEN $2 ELSE status END,
            last_contacted_at = CASE WHEN $3::date IS NOT NULL THEN greatest(coalesce(last_contacted_at, $3::date), $3::date) ELSE last_contacted_at END,
            need_level = CASE WHEN $4='asked' THEN 'asked' ELSE need_level END,
            need_product = CASE WHEN $4='asked' THEN $5 ELSE need_product END,
            need_quantity = coalesce(CASE WHEN $4='asked' THEN $6 END, need_quantity),
            need_source_url = coalesce(CASE WHEN $4='asked' THEN $7 END, need_source_url),
            need_seen_on = coalesce(CASE WHEN $4='asked' THEN $8::date END, need_seen_on),
            needs = CASE WHEN $5::text IS NULL OR $5 = ANY(needs) THEN needs ELSE array_append(needs, $5) END,
            updated_at = now()
          WHERE id=$1`, [existing.id, status, r.emailedOn, r.level, r.need, r.quantity, r.sourceUrl, r.seenOn]);
        out.updated++;
      } else {
        await this.db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, needs, contact_email, contact_source, discovered_by, audience,
            status, last_contacted_at, need_level, need_product, need_quantity, need_source_url, need_seen_on)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'hand-found','buyer',$9,$10::date,$11,$12,$13,$14,$15::date)`,
          [r.name, r.website, r.host, r.country, r.segment, r.need ? [r.need] : [], r.email, r.sheet, status, r.emailedOn,
            r.level === 'asked' ? 'asked' : 'general', r.level === 'asked' ? r.need : null, r.level === 'asked' ? r.quantity : null, r.level === 'asked' ? r.sourceUrl : null, r.level === 'asked' ? r.seenOn : null]);
        out.added++;
      }
      if (r.level === 'asked') out.asked++;
    }
    await audit(this.db, req.user.id, 'hand_found_buyers_import', 'buyer_prospects', undefined,
      { added: out.added, updated: out.updated, asked: out.asked, skipped: out.skipped.length }, req.ip);
    return out;
  }

  /**
   * 25 Dec: outreach holds. A domain or one address that a thread writes to by hand: every automatic stream skips it, the owner
   * outbox does not (see packages/core outreach-holds.ts). GET lists them with whether any automatic email ever went there.
   */
  @Get('procurement/outreach/holds')
  async holds() {
    const rows = (await this.db.query(`SELECT h.target, h.reason, h.held_until, h.created_at,
        (SELECT count(*)::int FROM outreach_log l WHERE l.direction='out' AND l.status='sent'
          AND (lower(l.to_email::text) = h.target OR lower(split_part(l.to_email::text, '@', 2)) = h.target OR lower(split_part(l.to_email::text, '@', 2)) LIKE '%.' || h.target)) auto_sent,
        (SELECT max(l.sent_at) FROM outreach_log l WHERE l.direction='out' AND l.status='sent'
          AND (lower(l.to_email::text) = h.target OR lower(split_part(l.to_email::text, '@', 2)) = h.target OR lower(split_part(l.to_email::text, '@', 2)) LIKE '%.' || h.target)) last_auto_sent
      FROM outreach_holds h ORDER BY h.created_at DESC`)).rows;
    return { holds: rows };
  }

  @Post('procurement/outreach/holds') @HttpCode(200)
  async addHolds(@Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    const p = z.object({ targets: z.array(z.string().max(254)).min(1).max(50), reason: z.string().trim().min(3).max(300),
      until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).safeParse(body);
    if (!p.success) throw new BadRequestException('Send targets (1-50 domains or addresses), a reason and optionally until (YYYY-MM-DD).');
    const added: string[] = []; const skipped: { target: string; reason: string }[] = [];
    for (const raw of p.data.targets) {
      const h = parseHold(raw);
      if ('error' in h) { skipped.push({ target: String(raw).slice(0, 80), reason: h.error }); continue; }
      await this.db.query(`INSERT INTO outreach_holds (target, reason, held_until, created_by) VALUES ($1,$2,$3,$4)
        ON CONFLICT (target) DO UPDATE SET reason=EXCLUDED.reason, held_until=EXCLUDED.held_until`, [h.target, p.data.reason, p.data.until ?? null, req.user.id]);
      added.push(h.target);
    }
    await audit(this.db, req.user.id, 'outreach_hold', 'outreach_holds', undefined, { added: added.length, skipped: skipped.length }, req.ip);
    return { added, skipped };
  }

  @Post('procurement/outreach/holds/remove') @HttpCode(200)
  async removeHold(@Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    const p = z.object({ target: z.string().trim().toLowerCase().min(3).max(254) }).safeParse(body);
    if (!p.success) throw new BadRequestException('One target.');
    const n = (await this.db.query(`DELETE FROM outreach_holds WHERE target=$1`, [p.data.target])).rowCount ?? 0;
    await audit(this.db, req.user.id, 'outreach_hold_remove', 'outreach_holds', p.data.target, undefined, req.ip);
    return { removed: n };
  }

  /** 23 Dec: a "stop" reply to a hand-sent email from info@ (owner outbox) isn't matched automatically; suppress it here the same day. */
  @Post('procurement/suppress') @HttpCode(200)
  async suppress(@Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    const p = z.object({ email: z.string().trim().toLowerCase().email().max(200) }).safeParse(body);
    if (!p.success) throw new BadRequestException('One email address.');
    await this.db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ($1,'replied_stop') ON CONFLICT DO NOTHING`, [p.data.email]);
    await this.db.query(`UPDATE buyer_prospects SET status='not_suitable' WHERE lower(contact_email::text)=$1 AND status='prospect'`, [p.data.email]);
    await audit(this.db, req.user.id, 'outreach_suppress', 'outreach_suppressions', p.data.email, undefined, req.ip);
    return { ok: true };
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

  /**
   * GMV day mix (no country above 40%): the most one country may take of automatic buyer emails. Empty = no cap. Owner sets it;
   * setting it never switches outreach on (that stays a separate owner decision).
   */
  @Post('procurement/buyer-outreach/country-share') @HttpCode(200)
  async setBuyerCountryShare(@Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    const p = z.object({ percent: z.number().min(5).max(95).nullable() }).safeParse(body ?? {});
    if (!p.success) throw new BadRequestException('Give a percent between 5 and 95, or null for no cap.');
    const v = p.data.percent == null ? null : Math.round(p.data.percent) / 100;
    const r = await this.db.query(v == null
      ? `UPDATE system_settings SET value = value - 'countryShare', updated_at=now(), updated_by=$1 WHERE key='buyer_outreach'`
      : `UPDATE system_settings SET value = value || jsonb_build_object('countryShare', $2::numeric), updated_at=now(), updated_by=$1 WHERE key='buyer_outreach'`,
      v == null ? [req.user.id] : [req.user.id, v]);
    if (!r.rowCount) throw new NotFoundException('buyer_outreach settings not found.');
    await audit(this.db, req.user.id, 'buyer_outreach_country_share', 'system_settings', 'buyer_outreach', { countryShare: v }, req.ip);
    return { ok: true, countryShare: v };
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
    if (rfq != null && tv.rfqFee === 'per_request') throw new BadRequestException(`Under supplier terms ${tv.version} the RFQ fee is set on each request (Open RFQs), not per supplier.`);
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
    // Owner 24 Dec 2026: pause (suspend) and resume, or remove for good. Removing never deletes: quotes and orders stay on record.
    const status = ({ verify: 'verified', reject: 'rejected', suspend: 'suspended', resume: 'verified', remove: 'removed' } as Record<string, string>)[decision];
    if (!Uuid.safeParse(id).success || !status) throw new BadRequestException();
    const note = z.object({ note: z.string().trim().max(1000).optional() }).parse(body ?? {}).note ?? '';
    if (decision === 'verify' && note.length < 5) throw new BadRequestException('Write what you checked (e.g. website, address, phone call) before verifying.');
    if (decision === 'remove' && note.length < 5) throw new BadRequestException('Write why this supplier is removed (at least 5 characters).');
    const cur = (await this.db.query(`SELECT status FROM supplier_accounts WHERE id=$1`, [id])).rows[0];
    if (!cur) throw new NotFoundException();
    if (cur.status === 'removed') throw new BadRequestException('This supplier was removed. Removing is final; they would need to register again.');
    if (decision === 'resume' && cur.status !== 'suspended') throw new BadRequestException('Only a paused (suspended) supplier can be resumed.');
    const s = (await this.db.query(`UPDATE supplier_accounts SET status=$2, status_note=coalesce($3, CASE WHEN $5 THEN status_note END), decided_by=$4, decided_at=now(), updated_at=now(),
        public_page = CASE WHEN $2='removed' THEN false ELSE public_page END, rfq_alerts = CASE WHEN $2='removed' THEN false ELSE rfq_alerts END,
        shop_listing = CASE WHEN $2='removed' THEN 'off' ELSE shop_listing END
      WHERE id=$1 RETURNING id, company, user_id, prospect_id`, [id, status, note || null, req.user.id, decision === 'resume'])).rows[0];
    if (!s) throw new NotFoundException();
    if (decision === 'remove') await this.db.query(`UPDATE rfq_quotes SET status='withdrawn' WHERE supplier_id=$1 AND status='submitted'`, [id]);
    await this.db.query(`UPDATE owner_actions SET status='done', resolved_at=now() WHERE dedupe_key=$1 AND status IN ('open','in_progress')`, [`supplier-verify-${id}`]);
    await audit(this.db, req.user.id, `supplier_${decision}`, 'supplier_account', id, { note }, req.ip);
    if (status !== 'verified') await syncSupplierShop(this.db, id); // a rejected or suspended supplier's items leave the shop
    const email = (await this.db.query(`SELECT email FROM users WHERE id=$1`, [s.user_id])).rows[0]?.email;
    if (email && smtpConfig(process.env) && (decision === 'verify' || decision === 'reject')) {
      await sendMail(this.db, process.env, { kind: 'supplier_notice', to: email, relatedId: id,
        subject: status === 'verified' ? `${brand()}: your supplier account is verified` : `${brand()}: about your supplier application`,
        text: status === 'verified'
          ? `Good news: your supplier account for ${s.company} is verified.\n\nNext steps at ${site()}/supplier:\n1. Accept the supplier terms (if you have not yet).\n2. Upload or update your catalogue (CSV, Excel or PDF).\n3. See open business requests for quotation and send quotes. BuySense states its fee on each request before you quote, and it is due only on completed orders.\n\nYou can also switch on a daily email of new requests that match what you sell.\n\n${brand()}\n${site()}`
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
  /**
   * 23 Dec: opening the link no longer unsubscribes by itself. Company email scanners (Defender, Mimecast and others) open
   * every link in a message, which removed real prospects without anyone asking. The page now asks the person to press a
   * button (a POST). Mail apps' one-click unsubscribe (List-Unsubscribe-Post, RFC 8058) is a POST too, so it still works at once.
   */
  @Get('stop')
  async stopGet(@Query('e') e: string, @Query('t') t: string, @Res() res: Response) {
    const email = String(e ?? '').trim().toLowerCase();
    const valid = email.includes('@') && email.length <= 254 && outreachStopValid(process.env, email, String(t ?? ''));
    const action = `/api/outreach/stop?e=${encodeURIComponent(email)}&t=${encodeURIComponent(String(t ?? ''))}`;
    res.status(valid ? 200 : 400).type('html').send(stopPage(valid
      ? `<h1>Stop BuySense emails?</h1><p>Press the button to stop all BuySense business emails to ${escapeHtml(email)}.</p>
        <form method="post" action="${escapeHtml(action)}"><button type="submit" style="font-size:16px;padding:10px 18px">Unsubscribe</button></form>`
      : `<h1>This link is not valid</h1><p>Please reply "stop" to our email instead and we will remove you.</p>`));
  }
  @Post('stop') @HttpCode(200)
  async stopPost(@Query('e') e: string, @Query('t') t: string, @Req() req: { headers: Record<string, string | undefined> }, @Res() res: Response) {
    const ok = await this.stop(e, t);
    if (String(req.headers.accept ?? '').includes('text/html')) {
      res.status(ok ? 200 : 400).type('html').send(stopPage(ok
        ? '<h1>You are unsubscribed</h1><p>BuySense will not email this address about business sourcing or partnerships again.</p>'
        : '<h1>This link is not valid</h1><p>Please reply "stop" to our email instead and we will remove you.</p>'));
      return;
    }
    if (!ok) { res.status(400).json({ message: 'Invalid link' }); return; }
    res.status(200).json({ ok: true });
  }
}

const escapeHtml = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const stopPage = (inner: string) => `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BuySense</title><body style="font-family:sans-serif;max-width:560px;margin:60px auto;padding:0 16px">${inner}</body>`;

const CATALOG_FILE_TYPES = { 'application/pdf': { ext: /\.pdf$/i, magic: (b: Buffer) => b.subarray(0, 5).toString('latin1') === '%PDF-', label: 'PDF' },
  'application/vnd.ms-excel': { ext: /\.xls$/i, magic: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])), label: 'Excel 97-2003 (.xls)' } } as const;
/** Checks a supplier catalogue file sent as raw bytes: PDF or old Excel only, real file signature, max 5 MB. */
export function checkCatalogFile(body: unknown, contentType: string, name: string | undefined): { name: string; type: keyof typeof CATALOG_FILE_TYPES; bytes: Buffer } {
  const type = contentType.split(';')[0]!.trim().toLowerCase() as keyof typeof CATALOG_FILE_TYPES;
  const t = CATALOG_FILE_TYPES[type];
  if (!t) throw new BadRequestException('Send a PDF or Excel file.');
  if (!Buffer.isBuffer(body) || body.length === 0) throw new BadRequestException('The file is empty or over 5 MB.');
  const clean = String(name ?? '').replace(/[\u0000-\u001f\\/]/g, '').trim().slice(-200);
  if (!clean || !t.ext.test(clean)) throw new BadRequestException(`The file name must end in ${type === 'application/pdf' ? '.pdf' : '.xls'}.`);
  if (!t.magic(body)) throw new BadRequestException(`That file is not a real ${t.label} file.`);
  return { name: clean, type, bytes: body };
}

const PARTNER_ROW = z.object({
  country: z.string().trim().toUpperCase(), name: z.string().trim().min(2).max(160), website: z.string().trim().url().max(300),
  email: z.string().trim().toLowerCase().email().max(200), sourceUrl: z.string().trim().url().max(500),
  does: z.string().trim().max(120).optional(), needs: z.array(z.string().trim().min(3).max(80)).max(3).optional(),
});
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
/** One hand-found agent: checked against the country rules, and the email must have been read on the agent's own site. */
export function partnerRow(raw: unknown): { error: string } | { country: string; name: string; website: string; host: string; email: string; sourceUrl: string; does?: string; needs: string[] } {
  const p = PARTNER_ROW.safeParse(raw);
  if (!p.success) return { error: `invalid ${p.error.issues[0]?.path.join('.') || 'row'}` };
  const r = p.data; const host = hostOf(r.website);
  if (!canEmailCountry(r.country)) return { error: `${r.country}: we don't email businesses there` };
  if (!host || hostOf(r.sourceUrl) !== host) return { error: 'the email must come from a page on the agent\'s own website' };
  if (excludedTrade(`${r.name} ${r.does ?? ''}`)) return { error: 'excluded trade' };
  const needs = (r.needs ?? []).filter((n) => !excludedTrade(n) && !/[@\[\]|*]|https?:/i.test(n));
  return { country: r.country, name: r.name, website: `https://${host}`, host, email: r.email, sourceUrl: r.sourceUrl, does: r.does, needs };
}

const HAND_BUYER_ROW = z.object({
  country: z.string().trim().toUpperCase(), name: z.string().trim().min(2).max(160), website: z.string().trim().url().max(300),
  email: z.string().trim().toLowerCase().email().max(200).optional(), segment: z.string().trim().min(2).max(80).optional(),
  need: z.string().trim().min(3).max(120).optional(), quantity: z.string().trim().max(80).optional(),
  level: z.enum(['asked', 'likely']).default('likely'), sourceUrl: z.string().trim().url().max(500).optional(),
  seenOn: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), emailedOn: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sheet: z.string().trim().max(40).optional(),
});
/**
 * One buyer from the deal desk's lead sheet. "asked" = the buyer stated this need on a page we can show (sourceUrl, date seen);
 * "likely" = our own reading (expansion news, the trade they are in), which is never worded to anyone as a request.
 */
export function handFoundBuyerRow(raw: unknown): { error: string } | { country: string; name: string; website: string; host: string; email: string | null; segment: string;
    need: string | null; quantity: string | null; level: 'asked' | 'likely'; sourceUrl: string | null; seenOn: string | null; emailedOn: string | null; sheet: string } {
  const p = HAND_BUYER_ROW.safeParse(raw);
  if (!p.success) return { error: `invalid ${p.error.issues[0]?.path.join('.') || 'row'}` };
  const r = p.data; const host = hostOf(r.website);
  if (!isCountryCode(r.country) || r.country === 'PK') return { error: `${r.country}: not a country we work with` };
  if (!host) return { error: 'invalid website' };
  const plain = (x?: string) => (x && !/[<>@\[\]|*{}]|https?:|www\./i.test(x) ? x : undefined);
  if ([r.need, r.quantity, r.segment].some((x) => x !== undefined && plain(x) === undefined)) return { error: 'links, addresses or markup in the need, quantity or trade' };
  if (excludedTrade(`${r.name} ${r.segment ?? ''} ${r.need ?? ''}`)) return { error: 'excluded trade' };
  if (r.level === 'asked' && (!r.need || !r.sourceUrl || !r.seenOn)) return { error: 'a stated need needs the item, the page it was posted on and the date seen' };
  const today = new Date().toISOString().slice(0, 10);
  if ((r.seenOn && r.seenOn > today) || (r.emailedOn && r.emailedOn > today)) return { error: 'date in the future' };
  if (r.emailedOn && !r.email) return { error: 'emailed on a date but no address given' };
  return { country: r.country, name: r.name, website: `https://${host}`, host, email: r.email ?? null, segment: (r.segment ?? 'hand-found buyers').toLowerCase(),
    need: r.need ?? null, quantity: r.quantity ?? null, level: r.level, sourceUrl: r.sourceUrl ?? null, seenOn: r.seenOn ?? null, emailedOn: r.emailedOn ?? null,
    sheet: `deal desk${r.sheet ? ` ${r.sheet}` : ''}` };
}
