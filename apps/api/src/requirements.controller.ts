/**
 * Public page of open requirements (owner 31 Dec 2026, attraction mission, point 1). First version: public procurement notices
 * already collected under open licences (open_tenders). No buyer name, contact or notice link leaves this API without a
 * registered business account, and nothing here sends an email. A private request shows only with the buyer's yes and our check
 * (request_shares, listings.controller.ts), as a text the buyer wrote for the public.
 */
import { Controller, Get, HttpCode, Param, Post, Body, Query, Req, UseGuards, BadRequestException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { publicRequirementTitle, requirementSource, requirementFit, sellingWords, excludedTrade, notTestRequestSql, unitOf, SCOPE_EXCLUDED_COUNTRIES } from '@gacp/core';
import { InjectPool } from './db.js';
import { AdminGuard, audit, type SessionUser } from './auth.js';
import { loadBuyer } from './account.controller.js';

const PAGE = 30;
const HIDDEN = 'requirements_hidden';
const Uuid = z.string().uuid();
interface Row { id: string; source: string; country_code: string | null; buyer_name: string | null; title: string; category: string | null; trade: string | null; closes_at: Date; published_on: string | null }
export interface PublicRequirement { id: string; kind: 'tender' | 'request'; title: string; details?: string | null; quantity?: number | null; unit?: string | null; category: string | null; trade: string | null; country: string | null; closesAt: string; publishedOn: string | null; source: { name: string; licence: string } | null }

@Controller()
export class RequirementsController {
  constructor(@InjectPool() private db: pg.Pool) {}

  /** Open notices we may show: known licence, allowed country and trade, not hidden by the owner, closing in more than a day. */
  private async open(id?: string): Promise<PublicRequirement[]> { return [...await this.requests(id), ...await this.tenders(id)]; }

  /** Private requests whose buyer agreed to show them. Gone at once when the buyer stops the request, switches it off or it ends. */
  private async requests(id?: string): Promise<PublicRequirement[]> {
    return (await this.db.query(`SELECT s.id, s.title, s.details, r.quantity, r.country_code, coalesce(least(r.expires_at, r.needed_by::timestamptz + interval '1 day'), r.expires_at) closes_at, s.decided_at::date::text published_on, r.request_text
      FROM request_shares s JOIN shopping_requests r ON r.id=s.request_id
      WHERE s.status='shown' AND ($1::uuid IS NULL OR s.id=$1) AND r.kind='business' AND r.active AND r.archived_at IS NULL AND r.confirmed_at IS NOT NULL
        AND r.expires_at > now() AND (r.needed_by IS NULL OR r.needed_by >= current_date) AND NOT (coalesce(r.country_code,'') = ANY($2::text[])) AND ${notTestRequestSql('r.')}
      ORDER BY s.decided_at DESC LIMIT 500`, [id ?? null, SCOPE_EXCLUDED_COUNTRIES])).rows.map((r) => ({ id: r.id, kind: 'request' as const, title: r.title, details: r.details, quantity: r.quantity, unit: unitOf(r.request_text),
        category: /\(service\)$/.test(r.request_text) ? 'services' : 'goods', trade: null, country: r.country_code?.trim() ?? null, closesAt: new Date(r.closes_at).toISOString(), publishedOn: r.published_on, source: null }));
  }

  private async tenders(id?: string): Promise<PublicRequirement[]> {
    const rows = (await this.db.query<Row>(`SELECT id, source, country_code, buyer_name, title, category, trade, closes_at, published_on::text FROM open_tenders t
      WHERE closes_at > now() + interval '1 day' AND ($1::uuid IS NULL OR id=$1) AND NOT (coalesce(country_code,'') = ANY($2::text[]))
        AND NOT EXISTS (SELECT 1 FROM system_settings s WHERE s.key=$3 AND s.value ? t.id::text)
      ORDER BY published_on DESC NULLS LAST, created_at DESC, id LIMIT 5000`, [id ?? null, SCOPE_EXCLUDED_COUNTRIES, HIDDEN])).rows;
    return rows.flatMap((r) => {
      const source = requirementSource(r.source); const title = publicRequirementTitle(r.title, r.buyer_name);
      if (!source || !title || excludedTrade(`${r.title} ${r.trade ?? ''}`)) return [];
      const trade = r.trade ? publicRequirementTitle(r.trade, r.buyer_name) : null;
      return [{ id: r.id, kind: 'tender' as const, title, category: ['goods', 'services', 'works'].includes(r.category ?? '') ? r.category : null, trade, country: r.country_code, closesAt: new Date(r.closes_at).toISOString(), publishedOn: r.published_on, source }];
    });
  }

  private async supplier(req: Request) {
    const u = await loadBuyer(this.db, req);
    if (!u) throw new UnauthorizedException('Please sign in.');
    const s = (await this.db.query(`SELECT id, status, categories FROM supplier_accounts WHERE user_id=$1`, [u.id])).rows[0];
    if (!s) throw new ForbiddenException('Register your business first.');
    if (['rejected', 'suspended', 'removed'].includes(s.status)) throw new ForbiddenException('This business account is not active.');
    return s as { id: string; status: string; categories: string[] };
  }

  @Get('requirements')
  async list(@Query('q') q?: string, @Query('country') country?: string, @Query('category') category?: string, @Query('page') page?: string, @Query('kind') kind?: string) {
    const all = await this.open();
    const cc = /^[A-Za-z]{2}$/.test(String(country ?? '')) ? String(country).toUpperCase() : null;
    const cat = ['goods', 'services', 'works'].includes(String(category)) ? String(category) : null;
    const want = String(q ?? '').toLowerCase().slice(0, 100).split(/\s+/).filter(Boolean).slice(0, 6);
    const hit = all.filter((r) => (!['tender', 'request'].includes(String(kind)) || r.kind === kind) && (!cc || r.country === cc) && (!cat || r.category === cat) && want.every((w) => `${r.title} ${r.trade ?? ''}`.toLowerCase().includes(w)));
    const pages = Math.max(1, Math.ceil(hit.length / PAGE)); const n = Math.min(pages, Math.max(1, Math.trunc(Number(page)) || 1));
    const countries = [...all.reduce((m, r) => (r.country ? m.set(r.country, (m.get(r.country) ?? 0) + 1) : m), new Map<string, number>())].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count);
    return { total: all.length, matching: hit.length, page: n, pages, countries, items: hit.slice((n - 1) * PAGE, n * PAGE) };
  }

  @Get('requirements/:id')
  async one(@Param('id') id: string) {
    const r = Uuid.safeParse(id).success ? (await this.open(id))[0] : undefined;
    if (!r) throw new NotFoundException();
    return r;
  }

  /** The reason to come back: open notices that share a word with what this business sells, newest first. */
  @Get('supplier/requirements')
  async mine(@Req() req: Request) {
    const s = await this.supplier(req);
    const items = (await this.db.query(`SELECT title FROM supplier_catalog_items WHERE supplier_id=$1 ORDER BY updated_at DESC LIMIT 500`, [s.id])).rows.map((r) => r.title as string);
    const sells = sellingWords([...s.categories, ...items]);
    if (!sells.size) return { needsCategories: true, total: 0, items: [] };
    const hits = (await this.open()).map((r) => ({ ...r, because: requirementFit(sells, r.title, r.trade).slice(0, 5) })).filter((r) => r.because.length);
    return { needsCategories: false, total: hits.length, items: hits.sort((a, b) => b.because.length - a.because.length).slice(0, 20) };
  }

  /** The official notice (public buyer and link), for registered businesses. They bid with the public buyer directly. */
  @Get('supplier/requirements/:id')
  async notice(@Param('id') id: string, @Req() req: Request) {
    await this.supplier(req);
    if (!Uuid.safeParse(id).success || !(await this.tenders(id)).length) throw new NotFoundException('This notice is closed.');
    const r = (await this.db.query(`SELECT buyer_name, notice_url FROM open_tenders WHERE id=$1`, [id])).rows[0];
    return { buyer: r.buyer_name as string | null, noticeUrl: /^https?:\/\//.test(r.notice_url ?? '') ? (r.notice_url as string) : null };
  }

  /** Owner's switch: take one notice off the public page (for example one we bid on ourselves), or put it back. */
  @Post('admin/requirements/:id/hide') @HttpCode(200) @UseGuards(AdminGuard)
  async hide(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { user: SessionUser }) {
    const p = z.object({ hidden: z.boolean() }).safeParse(body);
    if (!Uuid.safeParse(id).success || !p.success) throw new BadRequestException();
    if (!(await this.db.query(`SELECT 1 FROM open_tenders WHERE id=$1`, [id])).rowCount) throw new NotFoundException();
    await this.db.query(`INSERT INTO system_settings (key, value, updated_by) VALUES ($1, CASE WHEN $3 THEN jsonb_build_array($2::text) ELSE '[]'::jsonb END, $4)
      ON CONFLICT (key) DO UPDATE SET value = (system_settings.value - $2::text) || CASE WHEN $3 THEN jsonb_build_array($2::text) ELSE '[]'::jsonb END, updated_at=now(), updated_by=EXCLUDED.updated_by`, [HIDDEN, id, p.data.hidden, req.user.id]);
    await audit(this.db, req.user.id, p.data.hidden ? 'requirement_hidden' : 'requirement_shown', 'open_tender', id, {}, req.ip);
    return { ok: true, hidden: p.data.hidden };
  }
}
