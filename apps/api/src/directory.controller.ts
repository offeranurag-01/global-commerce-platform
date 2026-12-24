import { BadRequestException, Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import type pg from 'pg';
import { InjectPool } from './db.js';
import { AdminGuard, audit, type SessionUser } from './auth.js';
import { decrypt } from './security.js';

/**
 * Admin → Directory (owner 18 Dec 2026): one place to see every supplier, customer, business and lead across the five divisions
 * (Shop, Business, AI, RFQ, API), with each record's full details. Read-only: it only reads rows the agents and forms already store,
 * so every number is a real database count (no estimates). Synthetic test orders are left out. Opening a record or exporting a list
 * of personal data is written to the audit log.
 */

type Division = 'shop' | 'business' | 'ai' | 'rfq' | 'api';
interface ListType {
  label: string; division: Division; description: string;
  /** SELECT producing one row per record. Must expose `id` (text) and `created_at`. Built only from constants. */
  base: string;
  /** Columns of the base row matched by the free-text search. */
  search: string[];
  /** Optional filters: query name → base column. Values are checked against `pattern`. */
  filters: Record<string, { column: string; pattern: RegExp; options?: string[] }>;
  order: string;
  idPattern: RegExp;
}

const LOWER = /^[a-z_]{1,30}$/;
const COUNTRY = /^[A-Z]{2}$/;
const UUID = /^[0-9a-f-]{36}$/;
const sent = (col: string) => `(SELECT count(*)::int FROM outreach_log l WHERE l.${col} AND l.direction='out' AND l.status='sent')`;
const replies = (col: string) => `(SELECT count(*)::int FROM outreach_log l WHERE l.${col} AND l.direction='in')`;

export const DIRECTORY: Record<string, ListType> = {
  customers: {
    label: 'Customers', division: 'shop', description: 'Shoppers with a BuySense account or a real order (guest checkout included). Suppliers and staff are not listed here.',
    base: `WITH c AS (
        SELECT lower(email::text) email FROM users WHERE NOT is_admin AND deleted_at IS NULL AND email IS NOT NULL AND id NOT IN (SELECT user_id FROM supplier_accounts)
        UNION SELECT lower(email::text) FROM orders WHERE NOT is_synthetic)
      SELECT c.email id, c.email, u.display_name AS name, u.phone, coalesce(u.country_code, (SELECT o.country_code FROM orders o WHERE lower(o.email::text)=c.email ORDER BY o.created_at DESC LIMIT 1)) country_code,
        CASE WHEN u.id IS NULL THEN 'guest' WHEN u.email_verified_at IS NULL THEN 'unverified' ELSE 'account' END AS status,
        (SELECT count(*)::int FROM orders o WHERE lower(o.email::text)=c.email AND NOT o.is_synthetic AND o.paid_at IS NOT NULL) paid_orders,
        (SELECT string_agg(currency_code || ' ' || s, ' · ') FROM (SELECT currency_code, sum(total)::numeric(14,2)::text s FROM orders o WHERE lower(o.email::text)=c.email AND NOT o.is_synthetic AND o.paid_at IS NOT NULL GROUP BY 1) x) spent,
        (SELECT max(o.created_at) FROM orders o WHERE lower(o.email::text)=c.email AND NOT o.is_synthetic) last_order_at,
        (SELECT count(*)::int FROM shopping_requests r WHERE lower(r.email::text)=c.email) requests,
        coalesce(u.created_at, (SELECT min(o.created_at) FROM orders o WHERE lower(o.email::text)=c.email)) created_at
      FROM c LEFT JOIN users u ON lower(u.email::text)=c.email AND u.deleted_at IS NULL`,
    search: ['email', 'name', 'phone'], filters: { status: { column: 'status', pattern: LOWER, options: ['account', 'unverified', 'guest'] }, country: { column: 'country_code', pattern: COUNTRY } },
    order: 'paid_orders DESC, created_at DESC', idPattern: /^[^\s@]{1,200}@[^\s@]{1,200}$/,
  },
  newsletter: {
    label: 'Newsletter sign-ups', division: 'shop', description: 'Email sign-ups from the site. Only confirmed addresses may get marketing email.',
    base: `SELECT md5(token) id, email, CASE WHEN confirmed_at IS NULL THEN 'unconfirmed' ELSE 'confirmed' END AS status, confirmed_at, created_at FROM newsletter_signups`,
    search: ['email'], filters: { status: { column: 'status', pattern: LOWER, options: ['confirmed', 'unconfirmed'] } }, order: 'created_at DESC', idPattern: /^[0-9a-f]{32}$/,
  },
  programmes: {
    label: 'Affiliate programmes found', division: 'shop', description: 'Affiliate networks and programmes found by A16. A programme is not a partner until approved with evidence.',
    base: `SELECT id::text id, name, website, kind, network, country_code, commission, requirements, how_to_join, status, status_evidence, discovered_by, source_url, created_at
      FROM partner_prospects WHERE kind IN ('affiliate_network','affiliate_programme')`,
    search: ['name', 'website', 'network'], filters: { status: { column: 'status', pattern: LOWER, options: ['prospect', 'contacted', 'replied', 'applied', 'approved', 'rejected', 'not_suitable'] }, country: { column: 'country_code', pattern: COUNTRY } },
    order: 'created_at DESC', idPattern: UUID,
  },
  rfqs: {
    label: 'Business RFQs', division: 'business', description: 'Purchase requests from businesses (RFQ form, API). Confirmed means the buyer clicked the email link.',
    base: `SELECT r.id::text id, r.company, r.email, r.request_text, r.quantity, r.max_price::float max_price, r.currency_code, r.country_code, r.needed_by, r.details, r.source, r.utm_source, r.utm_campaign,
        CASE WHEN r.confirmed_at IS NULL THEN 'unconfirmed' WHEN r.active THEN 'active' ELSE 'closed' END AS status,
        (SELECT count(*)::int FROM rfq_quotes q WHERE q.request_id=r.id) supplier_quotes,
        (SELECT count(*)::int FROM business_quotes q WHERE q.request_id=r.id) buysense_quotes,
        r.confirmed_at, r.expires_at, r.created_at
      FROM shopping_requests r WHERE r.kind='business'`,
    search: ['company', 'email', 'request_text', 'details'], filters: { status: { column: 'status', pattern: LOWER, options: ['active', 'unconfirmed', 'closed'] }, country: { column: 'country_code', pattern: COUNTRY } },
    order: 'created_at DESC', idPattern: UUID,
  },
  buyer_leads: {
    label: 'Business buyer leads', division: 'business', description: 'Companies found by the free company finder and A20 as possible buyers or channel partners, with the address published on their own site.',
    base: `SELECT b.id::text id, b.name, b.website, b.country_code, b.segment, b.audience, b.needs, b.contact_email, b.contact_source, b.status, b.discovered_by,
        ${sent('buyer_prospect_id=b.id')} emails_sent, ${replies('buyer_prospect_id=b.id')} replies, b.last_contacted_at, b.created_at
      FROM buyer_prospects b`,
    search: ['name', 'website', 'contact_email', 'segment'], filters: { status: { column: 'status', pattern: LOWER, options: ['prospect', 'contacted', 'replied', 'signed_up', 'not_suitable'] }, country: { column: 'country_code', pattern: COUNTRY }, audience: { column: 'audience', pattern: LOWER, options: ['buyer', 'channel_partner'] } },
    order: 'created_at DESC', idPattern: UUID,
  },
  ai_requests: {
    label: 'AI shopping requests', division: 'ai', description: '“Find it for me”, Price Watch, extension and widget requests from shoppers. Agents A40/A62 search for matches.',
    base: `SELECT r.id::text id, r.email, r.request_text, r.brand, r.max_price::float max_price, r.currency_code, r.country_code, r.source,
        CASE WHEN r.confirmed_at IS NULL THEN 'unconfirmed' WHEN r.active THEN 'active' ELSE 'closed' END AS status,
        r.emails_sent matches_emailed, r.last_notified_at, r.confirmed_at, r.expires_at, r.created_at
      FROM shopping_requests r WHERE r.kind='personal'`,
    search: ['email', 'request_text', 'brand'], filters: { status: { column: 'status', pattern: LOWER, options: ['active', 'unconfirmed', 'closed'] }, source: { column: 'source', pattern: LOWER, options: ['site', 'watch', 'extension', 'widget', 'api'] }, country: { column: 'country_code', pattern: COUNTRY } },
    order: 'created_at DESC', idPattern: UUID,
  },
  suppliers: {
    label: 'Registered suppliers', division: 'rfq', description: 'Companies that registered at /supplier. Verify, set rates and shop listing in Admin → Procurement.',
    base: `SELECT s.id::text id, s.company, u.email, s.contact_name, s.phone, s.website, s.country_code, s.kind, s.categories, s.ships_to, s.status, s.status_note,
        s.terms_version, s.terms_accepted_at, s.shop_listing, s.catalog_feed_url,
        (SELECT count(*)::int FROM supplier_catalog_items i WHERE i.supplier_id=s.id) catalogue_items,
        (SELECT count(*)::int FROM rfq_quotes q WHERE q.supplier_id=s.id) quotes,
        (SELECT count(*)::int FROM rfq_quotes q WHERE q.supplier_id=s.id AND q.status='accepted') orders_won,
        s.description, s.created_at
      FROM supplier_accounts s JOIN users u ON u.id=s.user_id`,
    search: ['company', 'email', 'contact_name', 'website', 'phone'], filters: { status: { column: 'status', pattern: LOWER, options: ['pending', 'verified', 'rejected', 'suspended'] }, country: { column: 'country_code', pattern: COUNTRY }, kind: { column: 'kind', pattern: LOWER, options: ['manufacturer', 'distributor', 'wholesaler', 'dropship', 'print_on_demand', 'digital', 'software', 'other'] } },
    order: 'created_at DESC', idPattern: UUID,
  },
  supplier_leads: {
    label: 'Supplier leads', division: 'rfq', description: 'Possible suppliers found by A20 and the crawler, and the outreach A37 sent them. A lead is not a partner until it registers and you verify it.',
    base: `SELECT p.id::text id, p.name, p.website, p.kind, p.country_code, p.categories, p.contact_email, p.contact_source, p.fulfilment, p.requirements, p.status, p.status_evidence, p.discovered_by,
        ${sent('prospect_id=p.id')} emails_sent, ${replies('prospect_id=p.id')} replies, p.last_contacted_at,
        (SELECT s.status FROM supplier_accounts s WHERE s.prospect_id=p.id LIMIT 1) registered, p.created_at
      FROM partner_prospects p WHERE p.kind NOT IN ('affiliate_network','affiliate_programme')`,
    search: ['name', 'website', 'contact_email'], filters: { status: { column: 'status', pattern: LOWER, options: ['prospect', 'contacted', 'replied', 'applied', 'approved', 'rejected', 'not_suitable'] }, country: { column: 'country_code', pattern: COUNTRY }, kind: { column: 'kind', pattern: LOWER, options: ['manufacturer', 'distributor', 'wholesaler', 'dropship', 'print_on_demand', 'digital', 'software', 'other'] } },
    order: 'created_at DESC', idPattern: UUID,
  },
  companies: {
    label: 'Companies found (crawler)', division: 'rfq', description: 'Companies from open registries (SAM.gov, Wikidata) queued for the free crawler, which reads only the contact address on their own website. “found” = a published address was found.',
    base: `SELECT c.id::text id, c.name, c.website, c.country_code, c.role, c.industry, c.segment, c.source, c.status, c.contact_email, c.contact_source, c.note, c.checked_at, c.created_at
      FROM company_candidates c`,
    search: ['name', 'website', 'contact_email', 'industry'], filters: { status: { column: 'status', pattern: LOWER, options: ['queued', 'found', 'no_email', 'blocked', 'error', 'skipped'] }, role: { column: 'role', pattern: LOWER, options: ['supplier', 'buyer'] }, source: { column: 'source', pattern: LOWER }, country: { column: 'country_code', pattern: COUNTRY } },
    order: 'created_at DESC, id DESC', idPattern: /^\d{1,18}$/,
  },
  developers: {
    label: 'API developers', division: 'api', description: 'API keys created at /developers/keys (free beta), with metered calls.',
    base: `SELECT k.id::text id, u.email, k.name, k.prefix, k.status, k.daily_limit,
        (SELECT coalesce(sum(calls),0)::int FROM api_usage_daily d WHERE d.key_id=k.id AND d.day > current_date - 30) calls_30d,
        k.last_used_at, k.created_at
      FROM api_keys k JOIN users u ON u.id=k.user_id`,
    search: ['email', 'name', 'prefix'], filters: { status: { column: 'status', pattern: LOWER, options: ['active', 'revoked'] } }, order: 'created_at DESC', idPattern: UUID,
  },
  waitlist: {
    label: 'Early-access sign-ups', division: 'business', description: 'People who asked for early access to a division feature that is not built yet. Filter by division.',
    base: `SELECT w.id::text id, w.division, w.feature, w.email, w.company, w.note, w.division AS status, w.created_at FROM division_waitlist w`,
    search: ['email', 'company', 'note', 'feature'], filters: { division: { column: 'division', pattern: LOWER, options: ['shop', 'business', 'ai', 'rfq', 'api'] } }, order: 'created_at DESC', idPattern: UUID,
  },
};

/** What each Directory list allows (shown in Admin as one button). Lists not here keep every record. */
export const DIRECTORY_ACTIONS: Record<string, { action: string; label: string; explain: string }> = {
  buyer_leads: { action: 'stop', label: 'Remove from outreach', explain: 'Marked not suitable and the address goes on the do-not-email list. The record and past emails are kept.' },
  supplier_leads: { action: 'stop', label: 'Remove from outreach', explain: 'Marked not suitable and the address goes on the do-not-email list. The record and past emails are kept.' },
  companies: { action: 'skip', label: 'Remove from the crawler', explain: 'Marked skipped, so the crawler and outreach leave it alone.' },
  ai_requests: { action: 'close', label: 'Close this request', explain: 'No more match emails are sent. The request is kept.' },
  developers: { action: 'revoke', label: 'Revoke this API key', explain: 'The key stops working at once. Usage history is kept.' },
  newsletter: { action: 'delete', label: 'Delete this sign-up', explain: 'The address is removed from the newsletter list for good.' },
  waitlist: { action: 'delete', label: 'Delete this sign-up', explain: 'The early-access entry is removed for good.' },
};

const PAGE = 50;
const EXPORT_MAX = 20_000;

/** Builds the WHERE clause and parameters for a list from the query string. Unknown or malformed filters are a 400. */
export function buildFilter(t: ListType, q: Record<string, string | undefined>): { where: string; params: unknown[] } {
  const parts: string[] = []; const params: unknown[] = [];
  const text = (q.q ?? '').trim().slice(0, 100);
  if (text) { params.push(`%${text.replace(/[\\%_]/g, (c) => '\\' + c)}%`); parts.push(`concat_ws(' ', ${t.search.map((c) => `t.${c}::text`).join(', ')}) ILIKE $${params.length}`); }
  for (const [name, f] of Object.entries(t.filters)) {
    const v = q[name]; if (!v) continue;
    if (!f.pattern.test(v) || (f.options && !f.options.includes(v))) throw new BadRequestException(`Unknown ${name}.`);
    params.push(v); parts.push(`t.${f.column}=$${params.length}`);
  }
  return { where: parts.length ? `WHERE ${parts.join(' AND ')}` : '', params };
}

function csvCell(v: unknown): string {
  if (v == null) return '';
  let s = v instanceof Date ? v.toISOString() : Array.isArray(v) ? v.join('; ') : typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

@Controller('admin/directory')
@UseGuards(AdminGuard)
export class DirectoryAdminController {
  constructor(@InjectPool() private db: pg.Pool) {}

  private type(name: string): ListType {
    const t = Object.hasOwn(DIRECTORY, name) ? DIRECTORY[name] : undefined;
    if (!t) throw new NotFoundException('Unknown list.');
    return t;
  }

  /** Counts per division. Each figure names the list (and filter) that shows the records behind it. */
  @Get('summary')
  async summary() {
    const one = async (sql: string) => (await this.db.query(sql)).rows[0];
    const shop = await one(`SELECT
        (SELECT count(*)::int FROM users WHERE NOT is_admin AND deleted_at IS NULL AND id NOT IN (SELECT user_id FROM supplier_accounts)) accounts,
        (SELECT count(DISTINCT lower(email::text))::int FROM orders WHERE NOT is_synthetic AND paid_at IS NOT NULL) paying_customers,
        (SELECT count(*)::int FROM orders WHERE NOT is_synthetic AND paid_at IS NOT NULL) paid_orders,
        (SELECT count(*)::int FROM newsletter_signups WHERE confirmed_at IS NOT NULL) newsletter,
        (SELECT count(*)::int FROM partner_prospects WHERE kind IN ('affiliate_network','affiliate_programme')) programmes,
        (SELECT count(*)::int FROM partner_prospects WHERE kind IN ('affiliate_network','affiliate_programme') AND status='approved') programmes_approved`);
    const business = await one(`SELECT
        (SELECT count(*)::int FROM shopping_requests WHERE kind='business') rfqs,
        (SELECT count(*)::int FROM shopping_requests WHERE kind='business' AND confirmed_at IS NOT NULL AND active) rfqs_active,
        (SELECT count(*)::int FROM buyer_prospects) leads,
        (SELECT count(*)::int FROM buyer_prospects WHERE status IN ('contacted','replied','signed_up')) leads_contacted,
        (SELECT count(*)::int FROM buyer_prospects WHERE status IN ('replied','signed_up')) leads_replied,
        (SELECT count(*)::int FROM division_waitlist WHERE division='business') waitlist`);
    const ai = await one(`SELECT
        (SELECT count(*)::int FROM shopping_requests WHERE kind='personal') requests,
        (SELECT count(*)::int FROM shopping_requests WHERE kind='personal' AND active AND confirmed_at IS NOT NULL) requests_active,
        (SELECT count(*)::int FROM shopping_requests WHERE kind='personal' AND source='watch') watches,
        (SELECT count(*)::int FROM division_waitlist WHERE division='ai') waitlist`);
    const rfq = await one(`SELECT
        (SELECT count(*)::int FROM supplier_accounts) suppliers,
        (SELECT count(*)::int FROM supplier_accounts WHERE status='verified') suppliers_verified,
        (SELECT count(*)::int FROM supplier_accounts WHERE status='pending') suppliers_pending,
        (SELECT count(*)::int FROM partner_prospects WHERE kind NOT IN ('affiliate_network','affiliate_programme')) leads,
        (SELECT count(*)::int FROM partner_prospects WHERE kind NOT IN ('affiliate_network','affiliate_programme') AND status IN ('contacted','replied','applied','approved')) leads_contacted,
        (SELECT count(*)::int FROM partner_prospects WHERE kind NOT IN ('affiliate_network','affiliate_programme') AND status IN ('replied','applied','approved')) leads_replied,
        (SELECT count(*)::int FROM company_candidates) companies,
        (SELECT count(*)::int FROM company_candidates WHERE status='found') companies_found,
        (SELECT count(*)::int FROM rfq_quotes WHERE NOT is_synthetic) quotes,
        (SELECT count(*)::int FROM rfq_quotes WHERE NOT is_synthetic AND status='accepted') orders`);
    const api = await one(`SELECT
        (SELECT count(*)::int FROM api_keys WHERE status='active') keys,
        (SELECT count(DISTINCT user_id)::int FROM api_keys) developers,
        (SELECT coalesce(sum(calls),0)::int FROM api_usage_daily WHERE day > current_date - 30) calls_30d,
        (SELECT count(*)::int FROM division_waitlist WHERE division='api') waitlist`);
    type Tile = { label: string; value: number; list: string; filter?: Record<string, string> };
    const divisions: { code: Division; name: string; tiles: Tile[] }[] = [
      { code: 'shop', name: 'Shop', tiles: [
        { label: 'Customer accounts', value: shop.accounts, list: 'customers' },
        { label: 'Paying customers', value: shop.paying_customers, list: 'customers' },
        { label: 'Paid orders', value: shop.paid_orders, list: 'customers' },
        { label: 'Newsletter (confirmed)', value: shop.newsletter, list: 'newsletter', filter: { status: 'confirmed' } },
        { label: 'Affiliate programmes found', value: shop.programmes, list: 'programmes' },
        { label: 'Affiliate programmes approved', value: shop.programmes_approved, list: 'programmes', filter: { status: 'approved' } }] },
      { code: 'business', name: 'Business', tiles: [
        { label: 'Business RFQs', value: business.rfqs, list: 'rfqs' },
        { label: 'RFQs active', value: business.rfqs_active, list: 'rfqs', filter: { status: 'active' } },
        { label: 'Buyer leads found', value: business.leads, list: 'buyer_leads' },
        { label: 'Buyer leads contacted', value: business.leads_contacted, list: 'buyer_leads', filter: { status: 'contacted' } },
        { label: 'Buyer leads replied', value: business.leads_replied, list: 'buyer_leads', filter: { status: 'replied' } },
        { label: 'Early access (Business)', value: business.waitlist, list: 'waitlist', filter: { division: 'business' } }] },
      { code: 'ai', name: 'AI', tiles: [
        { label: 'Shopping requests', value: ai.requests, list: 'ai_requests' },
        { label: 'Requests active', value: ai.requests_active, list: 'ai_requests', filter: { status: 'active' } },
        { label: 'Price Watches', value: ai.watches, list: 'ai_requests', filter: { source: 'watch' } },
        { label: 'Early access (AI)', value: ai.waitlist, list: 'waitlist', filter: { division: 'ai' } }] },
      { code: 'rfq', name: 'RFQ', tiles: [
        { label: 'Registered suppliers', value: rfq.suppliers, list: 'suppliers' },
        { label: 'Verified suppliers', value: rfq.suppliers_verified, list: 'suppliers', filter: { status: 'verified' } },
        { label: 'Waiting for verification', value: rfq.suppliers_pending, list: 'suppliers', filter: { status: 'pending' } },
        { label: 'Supplier leads', value: rfq.leads, list: 'supplier_leads' },
        { label: 'Supplier leads contacted', value: rfq.leads_contacted, list: 'supplier_leads', filter: { status: 'contacted' } },
        { label: 'Supplier leads replied', value: rfq.leads_replied, list: 'supplier_leads', filter: { status: 'replied' } },
        { label: 'Companies in crawler', value: rfq.companies, list: 'companies' },
        { label: 'Companies with published email', value: rfq.companies_found, list: 'companies', filter: { status: 'found' } },
        { label: 'Supplier quotes', value: rfq.quotes, list: 'rfqs' },
        { label: 'Agreed RFQ orders', value: rfq.orders, list: 'rfqs' }] },
      { code: 'api', name: 'API', tiles: [
        { label: 'Active API keys', value: api.keys, list: 'developers', filter: { status: 'active' } },
        { label: 'Developers', value: api.developers, list: 'developers' },
        { label: 'API calls (30 days)', value: api.calls_30d, list: 'developers' },
        { label: 'Early access (API)', value: api.waitlist, list: 'waitlist', filter: { division: 'api' } }] },
    ];
    const lists = Object.entries(DIRECTORY).map(([key, t]) => ({ key, label: t.label, division: t.division, description: t.description,
      filters: Object.entries(t.filters).map(([name, f]) => ({ name, options: f.options ?? null })) }));
    return { divisions, lists };
  }

  @Get(':type')
  async list(@Param('type') type: string, @Query() q: Record<string, string | undefined>) {
    const t = this.type(type);
    const { where, params } = buildFilter(t, q);
    const page = Math.max(1, Math.min(10_000, Number.parseInt(q.page ?? '1', 10) || 1));
    const rows = (await this.db.query(`SELECT t.*, count(*) OVER()::int _total FROM (${t.base}) t ${where} ORDER BY ${t.order} LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params)).rows;
    const total = rows[0]?._total ?? (page > 1 ? (await this.db.query(`SELECT count(*)::int n FROM (${t.base}) t ${where}`, params)).rows[0].n : 0);
    for (const r of rows) delete r._total;
    return { type, label: t.label, page, pageSize: PAGE, total, rows };
  }

  /** CSV of the filtered list (max 20,000 rows). Audited: it contains business contact data. */
  @Get(':type/export.csv')
  async exportCsv(@Param('type') type: string, @Query() q: Record<string, string | undefined>, @Req() req: { user: SessionUser; ip?: string }, @Res() res: Response) {
    const t = this.type(type);
    const { where, params } = buildFilter(t, q);
    const rows = (await this.db.query(`SELECT t.* FROM (${t.base}) t ${where} ORDER BY ${t.order} LIMIT ${EXPORT_MAX}`, params)).rows;
    await audit(this.db, req.user.id, 'directory_export', 'directory', type, { rows: rows.length, filter: { ...q, page: undefined } }, req.ip);
    const cols = rows.length ? Object.keys(rows[0]) : ['id'];
    const body = [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\r\n') + '\r\n';
    res.setHeader('content-type', 'text/csv; charset=utf-8');
    res.setHeader('content-disposition', `attachment; filename="buysense-${type}-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.setHeader('cache-control', 'no-store');
    res.send(body);
  }

  /**
   * Owner 24 Dec 2026 ("apply everywhere"): stop, close or delete a record from the Directory. Records we must keep are never
   * deleted: leads are marked not suitable and their address goes on the do-not-email list; requests are closed; API keys
   * are revoked. Only sign-up lists with nothing attached (newsletter, early access) can be deleted. Suppliers, business
   * requests, affiliates and consultants have their own controls in Admin; customers (orders) and programmes are kept.
   */
  @Post(':type/:id/action') @HttpCode(200)
  async act(@Param('type') type: string, @Param('id') id: string, @Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    const t = this.type(type);
    if (!t.idPattern.test(id)) throw new BadRequestException();
    const b = (body ?? {}) as { action?: unknown; reason?: unknown };
    const action = String(b.action ?? ''); const reason = String(b.reason ?? '').trim().slice(0, 300);
    if (reason.length < 3) throw new BadRequestException('Give a short reason.');
    const allowed = DIRECTORY_ACTIONS[type];
    if (!allowed || allowed.action !== action) throw new BadRequestException('That action is not available for this list.');
    let n = 0;
    const one = async (sql: string, p: unknown[]) => { n = (await this.db.query(sql, p)).rowCount ?? 0; };
    switch (type) {
      case 'buyer_leads': {
        const r = (await this.db.query(`UPDATE buyer_prospects SET status='not_suitable', updated_at=now() WHERE id=$1 RETURNING contact_email`, [id])).rows[0];
        n = r ? 1 : 0; if (r?.contact_email) await this.db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ($1,'owner') ON CONFLICT DO NOTHING`, [r.contact_email]);
        break;
      }
      case 'supplier_leads': {
        const r = (await this.db.query(`UPDATE partner_prospects SET status='not_suitable', status_evidence=coalesce(status_evidence,'') || ' Removed by owner.', updated_at=now()
          WHERE id=$1 AND kind NOT IN ('affiliate_network','affiliate_programme') RETURNING contact_email`, [id])).rows[0];
        n = r ? 1 : 0; if (r?.contact_email) await this.db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ($1,'owner') ON CONFLICT DO NOTHING`, [r.contact_email]);
        break;
      }
      case 'companies': await one(`UPDATE company_candidates SET status='skipped', note=left(coalesce(note,'') || ' Removed by owner.', 500) WHERE id=$1`, [id]); break;
      case 'ai_requests': await one(`UPDATE shopping_requests SET active=false WHERE id=$1 AND kind='personal'`, [id]); break;
      case 'developers': await one(`UPDATE api_keys SET status='revoked' WHERE id=$1`, [id]); break;
      case 'newsletter': await one(`DELETE FROM newsletter_signups WHERE md5(token)=$1`, [id]); break;
      case 'waitlist': await one(`DELETE FROM division_waitlist WHERE id=$1`, [id]); break;
    }
    if (!n) throw new NotFoundException();
    await audit(this.db, req.user.id, `directory_${action}`, type, id, { reason }, req.ip);
    return { ok: true, action };
  }

  /** One record with everything linked to it (outreach emails, quotes, orders, addresses). Audited. */
  @Get(':type/:id')
  async detail(@Param('type') type: string, @Param('id') id: string, @Req() req: { user: SessionUser; ip?: string }) {
    const t = this.type(type);
    if (!t.idPattern.test(id)) throw new BadRequestException();
    const key = type === 'customers' ? id.toLowerCase() : id;
    const record = (await this.db.query(`SELECT t.* FROM (${t.base}) t WHERE t.id=$1`, [key])).rows[0];
    if (!record) throw new NotFoundException();
    const q = async (sql: string, p: unknown[]) => (await this.db.query(sql, p)).rows;
    const outreach = (col: string, v: unknown) => q(`SELECT direction, step, to_email, subject, left(body, 4000) body, status, campaign, coalesce(sent_at, created_at) at, created_by
      FROM outreach_log WHERE ${col}=$1 ORDER BY created_at DESC LIMIT 50`, [v]);
    const related: Record<string, unknown> = {};
    const requestEmails = (v: unknown) => q(`SELECT kind, to_email, subject, status, error, provider_message_id, sent_at FROM email_log WHERE related_id=$1::text ORDER BY sent_at DESC LIMIT 20`, [v]);
    switch (type) {
      case 'customers': {
        related.orders = await q(`SELECT o.id, o.status, o.total::float total, o.currency_code, o.country_code, o.created_at, o.paid_at, o.shipped_at, o.delivered_at,
            (SELECT string_agg(i.quantity || ' × ' || coalesce(p.title, '?'), '; ') FROM order_items i JOIN offers f ON f.id=i.offer_id LEFT JOIN products p ON p.id=f.product_id WHERE i.order_id=o.id) items
          FROM orders o WHERE lower(o.email::text)=$1 AND NOT o.is_synthetic ORDER BY o.created_at DESC LIMIT 100`, [key]);
        const addr = await q(`SELECT a.label, a.address_enc, a.is_default FROM buyer_addresses a JOIN users u ON u.id=a.user_id WHERE lower(u.email::text)=$1 AND u.deleted_at IS NULL ORDER BY a.is_default DESC`, [key]);
        related.addresses = addr.map((a) => { let v: Record<string, string> = {}; try { v = JSON.parse(decrypt(a.address_enc)); } catch { /* key rotated */ } return { label: a.label, isDefault: a.is_default, ...v }; });
        related.requests = await q(`SELECT kind, request_text, source, active, created_at FROM shopping_requests WHERE lower(email::text)=$1 ORDER BY created_at DESC LIMIT 50`, [key]);
        related.earlyAccess = await q(`SELECT division, feature, company, note, created_at FROM division_waitlist WHERE lower(email::text)=$1`, [key]);
        break;
      }
      case 'programmes': related.outreach = await outreach('prospect_id', id); break;
      case 'supplier_leads': {
        related.outreach = await outreach('prospect_id', id);
        related.supplierAccount = await q(`SELECT id, company, status, created_at FROM supplier_accounts WHERE prospect_id=$1`, [id]);
        break;
      }
      case 'buyer_leads': {
        related.outreach = await outreach('buyer_prospect_id', id);
        if (record.contact_email) related.requests = await q(`SELECT kind, request_text, company, quantity, created_at FROM shopping_requests WHERE email=$1 ORDER BY created_at DESC LIMIT 20`, [record.contact_email]);
        break;
      }
      case 'companies': {
        related.supplierLead = await q(`SELECT id, name, status, last_contacted_at FROM partner_prospects WHERE host=(SELECT host FROM company_candidates WHERE id=$1::bigint)`, [id]);
        related.buyerLead = await q(`SELECT id, name, status, last_contacted_at FROM buyer_prospects WHERE host=(SELECT host FROM company_candidates WHERE id=$1::bigint)`, [id]);
        break;
      }
      case 'suppliers': {
        related.catalogue = await q(`SELECT sku, title, category, unit_price::float unit_price, currency_code, moq, lead_days, stock, ships_from, url FROM supplier_catalog_items WHERE supplier_id=$1 ORDER BY updated_at DESC LIMIT 100`, [id]);
        related.quotes = await q(`SELECT q.status, q.quantity, q.unit_price::float unit_price, q.currency_code, q.shipping::float shipping, q.lead_days, q.valid_until, q.created_at, r.request_text, r.company buyer
          FROM rfq_quotes q JOIN shopping_requests r ON r.id=q.request_id WHERE q.supplier_id=$1 ORDER BY q.created_at DESC LIMIT 100`, [id]);
        related.outreach = await outreach('prospect_id', (await q(`SELECT prospect_id FROM supplier_accounts WHERE id=$1`, [id]))[0]?.prospect_id ?? null);
        break;
      }
      case 'rfqs': {
        related.supplierQuotes = await q(`SELECT q.status, s.company supplier, s.country_code, q.quantity, q.unit_price::float unit_price, q.currency_code, q.shipping::float shipping, q.tax::float tax, q.fees::float fees,
            q.lead_days, q.valid_until, q.notes, q.commission_amount::float commission_amount, q.buyer_paid_at, q.delivered_at, q.created_at
          FROM rfq_quotes q JOIN supplier_accounts s ON s.id=q.supplier_id WHERE q.request_id=$1 ORDER BY q.created_at`, [id]);
        related.buysenseQuotes = await q(`SELECT q.status, p.title, q.quantity, q.unit_price::float unit_price, q.total::float total, q.margin::float margin, q.currency_code, q.created_at
          FROM business_quotes q JOIN products p ON p.id=q.product_id WHERE q.request_id=$1`, [id]);
        related.emails = await requestEmails(id);
        break;
      }
      // 24 Dec: was the confirmation (and later email) for this request created, sent or failed? Read from the mail log.
      case 'ai_requests': related.emails = await requestEmails(id); break;
      case 'developers': related.usage = await q(`SELECT endpoint, sum(calls)::int calls, sum(errors)::int errors FROM api_usage_daily WHERE key_id=$1 AND day > current_date - 30 GROUP BY 1 ORDER BY 2 DESC`, [id]); break;
      default: break;
    }
    await audit(this.db, req.user.id, 'directory_view', type, String(id).slice(0, 200), undefined, req.ip);
    return { type, label: t.label, record, related, action: DIRECTORY_ACTIONS[type] ?? null };
  }
}
