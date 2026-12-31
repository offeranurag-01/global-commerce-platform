/**
 * Admin: buyer needs and our own supplier book on the site (owner 28 Dec 2026: "First put all agents at website and hold
 * project agents"). The threads' requirement list and supplier book are uploaded here as CSV (Content-Type text/csv), never
 * kept in git. Matching is rule-based (packages/core needs-match.ts): no AI, nothing is emailed from here.
 */
import { BadRequestException, Body, Controller, Get, HttpCode, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type pg from 'pg';
import type { Request, Response } from 'express';
import { importRequirementList, importSupplierBook, syncTenderNeeds, rematchNeeds, needsSummary, importPurchasePages, purchasePagesSummary } from '@gacp/db';
import { z } from 'zod';
import { InjectPool } from './db.js';
import { AdminGuard, audit, type SessionUser } from './auth.js';

const MAX_CSV_BYTES = 5 * 1024 * 1024;
/** The request body as text, read from the stream like the commission report import (text/csv has no body parser). */
async function csvText(req: Request): Promise<string> {
  if (!String(req.headers['content-type'] ?? '').startsWith('text/csv')) throw new BadRequestException('Send the CSV file itself, with Content-Type text/csv.');
  const chunks: Buffer[] = []; let n = 0;
  for await (const c of req as unknown as AsyncIterable<Buffer>) { n += c.length; if (n > MAX_CSV_BYTES) throw new BadRequestException('CSV larger than 5 MB'); chunks.push(c); }
  const t = Buffer.concat(chunks).toString('utf8');
  if (!t.trim() || !t.includes('\n')) throw new BadRequestException('The CSV needs a header row and at least one row.');
  return t;
}
type AReq = Request & { user: SessionUser };

@Controller('admin/needs')
@UseGuards(AdminGuard)
export class NeedsAdminController {
  constructor(@InjectPool() private db: pg.Pool) {}

  @Get()
  async list(@Query('country') country?: string, @Query('trade') trade?: string, @Query('missing') missing?: string,
    @Query('state') state?: string, @Query('matched') matched?: string, @Query('limit') limit?: string) {
    const where = [`n.state = ANY($1)`]; const args: unknown[] = [state === 'closed' ? ['closed'] : state === 'complete' ? ['complete'] : ['open', 'complete']];
    if (country && /^[A-Za-z]{2}$/.test(country)) { args.push(country.toUpperCase()); where.push(`n.country_code = $${args.length}`); }
    if (trade) { args.push(trade.slice(0, 200)); where.push(`n.trade = $${args.length}`); }
    if (missing && ['item', 'spec', 'quantity', 'place', 'date'].includes(missing)) { args.push(missing); where.push(`$${args.length} = ANY(n.missing)`); }
    if (matched === 'yes') where.push(`EXISTS (SELECT 1 FROM site_need_matches m WHERE m.need_id=n.id AND m.taken_by IS NULL)`);
    if (matched === 'no') where.push(`NOT EXISTS (SELECT 1 FROM site_need_matches m WHERE m.need_id=n.id AND m.taken_by IS NULL)`);
    args.push(Math.min(Math.max(Number(limit) || 100, 1), 500));
    const needs = (await this.db.query(`SELECT n.id, n.source, n.record, n.buyer_name, n.country_code, n.item, n.spec, n.quantity, n.place, n.needed_by, n.closes_at,
        n.trade, n.owner_thread, n.notice_url, n.state, n.missing, n.evidence, n.updated_at,
        coalesce((SELECT json_agg(json_build_object('company', s.company, 'country', s.country_code, 'bookNo', s.book_no, 'status', s.status, 'score', m.score, 'reason', m.reason, 'takenBy', m.taken_by) ORDER BY (m.taken_by IS NULL) DESC, m.score DESC)
          FROM site_need_matches m JOIN book_suppliers s ON s.id=m.supplier_id WHERE m.need_id=n.id), '[]') suppliers
      FROM site_needs n WHERE ${where.join(' AND ')}
      ORDER BY (n.state='complete') DESC, n.closes_at NULLS LAST, n.updated_at DESC LIMIT $${args.length}`, args)).rows;
    return { summary: await needsSummary(this.db), needs };
  }

  @Post('import/requirements') @HttpCode(200)
  async importRequirements(@Req() req: AReq) {
    const r = await importRequirementList(this.db, await csvText(req));
    const m = await rematchNeeds(this.db);
    await audit(this.db, req.user.id, 'needs_import', 'site_needs', undefined, { added: r.added, updated: r.updated, skipped: r.skipped.length }, req.ip);
    return { ...r, match: m };
  }

  @Post('import/suppliers') @HttpCode(200)
  async importSuppliers(@Req() req: AReq) {
    const r = await importSupplierBook(this.db, await csvText(req));
    const m = await rematchNeeds(this.db);
    await audit(this.db, req.user.id, 'supplier_book_import', 'book_suppliers', undefined, { added: r.added, updated: r.updated, skipped: r.skipped.length }, req.ip);
    return { ...r, match: m };
  }

  /** Re-reads open tenders into needs and matches everything again (the A37 run does the same every hour). */
  @Post('rematch') @HttpCode(200)
  async rematch(@Req() req: { user: SessionUser; ip?: string }) {
    const t = await syncTenderNeeds(this.db);
    const m = await rematchNeeds(this.db);
    await audit(this.db, req.user.id, 'needs_rematch', 'site_needs', undefined, { ...t, ...m }, req.ip);
    return { tenders: t, match: m };
  }

  // ---------- private buyer pages (B2, 29 Dec 2026), read by A64 ----------
  /** The teams' page list (CSV: URL, Company, Country, Trade, Source, Thread). Nothing is read until A64's next run. */
  @Post('pages/import') @HttpCode(200)
  async importPages(@Req() req: AReq) {
    const r = await importPurchasePages(this.db, await csvText(req));
    await audit(this.db, req.user.id, 'purchase_pages_import', 'purchase_pages', undefined, { added: r.added, updated: r.updated, skipped: r.skipped.length }, req.ip);
    return r;
  }

  /** 29 Dec 2026 (BUYERTEAM): the needs A64 found since `hours` ago (default 24) as CSV, for the morning hand-over to one team each. */
  @Get('pages/new.csv')
  async newPageNeeds(@Query('hours') hours: string | undefined, @Res() res: Response) {
    const h = Math.min(Math.max(Number(hours) || 24, 1), 24 * 14);
    const rows = (await this.db.query(`SELECT n.buyer_name, n.country_code, n.item, n.spec, n.quantity, n.place, n.needed_by, n.state, n.notice_url, n.evidence, n.owner_thread, n.created_at
        FROM site_needs n WHERE n.source='page' AND n.created_at > now() - make_interval(hours => $1) ORDER BY n.created_at`, [h])).rows;
    const q = (v: unknown) => { const t = v == null ? '' : v instanceof Date ? v.toISOString() : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const head = ['Company', 'Country', 'Item', 'Spec', 'Quantity', 'Place', 'Date', 'State', 'Page', 'Words on the page', 'Thread', 'Found (UTC)'];
    const body = rows.map((r) => [r.buyer_name, r.country_code, r.item, r.spec, r.quantity, r.place, r.needed_by, r.state, r.notice_url, r.evidence, r.owner_thread, r.created_at].map(q).join(','));
    res.setHeader('content-type', 'text/csv; charset=utf-8');
    res.setHeader('content-disposition', `attachment; filename="needs-from-website-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send([head.join(','), ...body].join('\n') + '\n');
  }

  @Get('pages')
  async pages() {
    const compare = (await this.db.query(`SELECT key, value FROM system_settings WHERE key IN ('private_pages_compare','private_pages_compare_result')`)).rows;
    return { ...(await purchasePagesSummary(this.db)), compareWaiting: compare.find((r) => r.key === 'private_pages_compare')?.value ?? null,
      compareResult: compare.find((r) => r.key === 'private_pages_compare_result')?.value ?? null };
  }

  /** Quality test: up to 20 page URLs, read by Haiku and by Opus on A64's next run (Run now), nothing saved. Costs about USD 0.45. */
  @Post('pages/compare') @HttpCode(200)
  async compare(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ urls: z.array(z.string().url().regex(/^https?:\/\//).max(600)).min(1).max(20) }).safeParse(body);
    if (!p.success) throw new BadRequestException('urls must be 1-20 http(s) page links');
    await this.db.query(`INSERT INTO system_settings (key, value) VALUES ('private_pages_compare', $1::jsonb)
      ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`, [JSON.stringify({ urls: p.data.urls, requestedAt: new Date().toISOString() })]);
    await audit(this.db, req.user.id, 'purchase_pages_compare', 'purchase_pages', undefined, { urls: p.data.urls.length }, req.ip);
    return { queued: p.data.urls.length, next: 'Run A64 now (Admin → Agents) or wait for its daily run' };
  }
}
