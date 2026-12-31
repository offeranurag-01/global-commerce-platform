/**
 * Public listings people ask for themselves (owner 31 Dec 2026, attraction mission): a buyer's request shown with the buyer's
 * consent, and offers of verified suppliers (surplus stock, free capacity, distributors wanted). Nothing shows before a person at
 * BuySense approved the text, no name or contact shows at all, and every enquiry goes through BuySense. No email is sent here.
 */
import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param, Post, Put, Query, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { OFFER_KINDS, SCOPE_EXCLUDED_COUNTRIES, excludedTrade, namesPrice, offerRef, publicTextProblem, termsAccepted, type OfferKind } from '@gacp/core';
import { InjectPool } from './db.js';
import { AdminGuard, audit, type SessionUser } from './auth.js';
import { loadBuyer } from './account.controller.js';

const FORM_LIMIT = { default: { limit: 10, ttl: 60_000 } };
const Uuid = z.string().uuid();
const uuid = (id: string) => { if (!Uuid.safeParse(id).success) throw new NotFoundException(); return id; };
const MAX_OFFERS = 10;
const plain = (s: string) => s.replace(/[<>]/g, '').replace(/[ \t]+/g, ' ').trim();
const Title = z.string().transform(plain).pipe(z.string().min(5, 'Please write a title of at least 5 characters.').max(140, 'Please keep the title under 140 characters.'));

@Controller()
export class ListingsController {
  constructor(@InjectPool() private db: pg.Pool) {}

  private async user(req: Request) { const u = await loadBuyer(this.db, req); if (!u) throw new UnauthorizedException('Please sign in.'); return u; }
  private async supplier(req: Request) {
    const u = await this.user(req);
    const s = (await this.db.query(`SELECT * FROM supplier_accounts WHERE user_id=$1`, [u.id])).rows[0];
    if (!s) throw new ForbiddenException('Register your company first.');
    if (s.status !== 'verified') throw new ForbiddenException('You can add offers once we have verified your company.');
    return s;
  }
  private check(text: string, company?: string | null) {
    const p = publicTextProblem(text, company); if (p) throw new BadRequestException(p);
    if (excludedTrade(text)) throw new BadRequestException('Sorry, we can’t list this kind of product.');
  }

  // ---- Buyer: show my request ----
  @Get('account/rfq-shares')
  async shares(@Req() req: Request) {
    const u = await this.user(req);
    return (await this.db.query(`SELECT s.id, s.request_id, s.title, s.details, s.status FROM request_shares s JOIN shopping_requests r ON r.id=s.request_id WHERE lower(r.email::text)=lower($1)`, [u.email])).rows;
  }

  @Put('account/rfqs/:id/share') @HttpCode(200) @Throttle(FORM_LIMIT)
  async share(@Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    uuid(id); const u = await this.user(req);
    const r = (await this.db.query(`SELECT company, active AND confirmed_at IS NOT NULL AND archived_at IS NULL AND expires_at > now() open FROM shopping_requests WHERE id=$1 AND kind='business' AND lower(email::text)=lower($2)`, [id, u.email])).rows[0];
    if (!r) throw new NotFoundException();
    const p = z.discriminatedUnion('on', [z.object({ on: z.literal(false) }),
      z.object({ on: z.literal(true), consent: z.literal(true, 'Please tick that we may show this text.'), title: Title, details: z.string().transform(plain).pipe(z.string().max(1000)).optional() })]).safeParse(body);
    if (!p.success) throw new BadRequestException(p.error.issues[0]?.message ?? 'Please check the text.');
    if (!p.data.on) { await this.db.query(`UPDATE request_shares SET status='off', updated_at=now() WHERE request_id=$1`, [id]); return { ok: true, status: 'off' }; }
    if (!r.open) throw new BadRequestException('Only an open, confirmed request can be shared.');
    const { title, details } = p.data; this.check(`${title}\n${details ?? ''}`, r.company);
    // Every save is checked again by a person before it shows.
    await this.db.query(`INSERT INTO request_shares (request_id, title, details) VALUES ($1,$2,$3)
      ON CONFLICT (request_id) DO UPDATE SET title=EXCLUDED.title, details=EXCLUDED.details, status='pending', consent_at=now(), decided_by=NULL, decided_at=NULL, updated_at=now()`, [id, title, details || null]);
    await this.tellOwner(); return { ok: true, status: 'pending' };
  }

  // ---- Supplier: my offers ----
  @Get('supplier/offers')
  async mine(@Req() req: Request) {
    const s = await this.supplier(req);
    return (await this.db.query(`SELECT id, kind, title, details, quantity, status, expires_at, expires_at <= now() expired FROM supplier_offers WHERE supplier_id=$1 AND status<>'off' ORDER BY created_at DESC LIMIT 50`, [s.id])).rows;
  }

  @Post('supplier/offers') @HttpCode(201) @Throttle(FORM_LIMIT)
  async add(@Body() body: unknown, @Req() req: Request) {
    const s = await this.supplier(req);
    if (!termsAccepted(s)) throw new ForbiddenException('Please accept the supplier terms first (in your portal).');
    const p = z.object({ kind: z.enum(Object.keys(OFFER_KINDS) as [OfferKind, ...OfferKind[]]), title: Title,
      details: z.string().transform(plain).pipe(z.string().min(20, 'Please describe the offer in at least 20 characters.').max(1000)),
      quantity: z.string().transform(plain).pipe(z.string().max(80)).optional(), days: z.union([z.literal(30), z.literal(60), z.literal(90)]).default(30) }).safeParse(body);
    if (!p.success) throw new BadRequestException(p.error.issues[0]?.message ?? 'Please check the offer.');
    const d = p.data; this.check(`${d.title}\n${d.details}\n${d.quantity ?? ''}`, s.company);
    if (namesPrice(`${d.title} ${d.details} ${d.quantity ?? ''}`)) throw new BadRequestException('Please leave out prices. Buyers get a quotation from BuySense.');
    const open = Number((await this.db.query(`SELECT count(*) n FROM supplier_offers WHERE supplier_id=$1 AND status IN ('pending','shown') AND expires_at > now()`, [s.id])).rows[0].n);
    if (open >= MAX_OFFERS) throw new BadRequestException(`You already have ${MAX_OFFERS} open offers. Please remove one first.`);
    const id = (await this.db.query(`INSERT INTO supplier_offers (supplier_id, kind, title, details, quantity, expires_at) VALUES ($1,$2,$3,$4,$5, now() + make_interval(days => $6)) RETURNING id`,
      [s.id, d.kind, d.title, d.details, d.quantity || null, d.days])).rows[0].id;
    await this.tellOwner(); return { id, status: 'pending' };
  }

  @Post('supplier/offers/:id/remove') @HttpCode(200)
  async remove(@Param('id') id: string, @Req() req: Request) {
    const s = await this.supplier(req);
    if (!(await this.db.query(`UPDATE supplier_offers SET status='off' WHERE id=$1 AND supplier_id=$2`, [uuid(id), s.id])).rowCount) throw new NotFoundException();
    return { ok: true };
  }

  // ---- Public: no company name, contact or company page ----
  private async live(id?: string) {
    return (await this.db.query(`SELECT o.id, o.kind, o.title, o.details, o.quantity, s.country_code country, s.kind seller, o.expires_at "expiresAt"
      FROM supplier_offers o JOIN supplier_accounts s ON s.id=o.supplier_id
      WHERE o.status='shown' AND o.expires_at > now() AND s.status='verified' AND ($1::uuid IS NULL OR o.id=$1) AND NOT (s.country_code = ANY($2::text[])) ORDER BY o.decided_at DESC LIMIT 200`, [id ?? null, SCOPE_EXCLUDED_COUNTRIES])).rows
      .map((o) => ({ ...o, ref: offerRef(o.id) }));
  }
  @Get('offers')
  async offers(@Query('kind') kind?: string) { return { offers: (await this.live()).filter((o) => !(String(kind) in OFFER_KINDS) || o.kind === kind) }; }
  @Get('offers/:id')
  async offer(@Param('id') id: string) { const o = (await this.live(uuid(id)))[0]; if (!o) throw new NotFoundException(); return o; }

  // ---- Our check before anything shows ----
  @Get('admin/listings') @UseGuards(AdminGuard)
  async list() {
    const [requests, offers] = await Promise.all([
      this.db.query(`SELECT s.id, 'request' "table", 'Buyer request' label, s.title, s.details, md5(s.title || coalesce(s.details,'')) seen, s.status, r.quantity::text quantity, r.country_code country, r.company, r.expires_at FROM request_shares s JOIN shopping_requests r ON r.id=s.request_id
        WHERE s.status IN ('pending','shown') AND r.active AND r.expires_at > now() ORDER BY s.updated_at DESC LIMIT 200`),
      this.db.query(`SELECT o.id, 'offer' "table", o.kind, o.title, o.details, md5(o.title || coalesce(o.details,'')) seen, o.status, o.quantity, s.country_code country, s.company, o.expires_at FROM supplier_offers o JOIN supplier_accounts s ON s.id=o.supplier_id
        WHERE o.status IN ('pending','shown') AND o.expires_at > now() ORDER BY o.created_at DESC LIMIT 200`)]);
    return [...requests.rows, ...offers.rows.map((o) => ({ ...o, label: OFFER_KINDS[o.kind as OfferKind], ref: offerRef(o.id) }))].sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'));
  }
  @Post('admin/listings/:table/:id/:decision') @HttpCode(200) @UseGuards(AdminGuard)
  async decide(@Param('table') table: string, @Param('id') id: string, @Param('decision') decision: string, @Body() body: unknown, @Req() req: Request & { user: SessionUser }) {
    const t = table === 'request' ? 'request_shares' : table === 'offer' ? 'supplier_offers' : null; const status = decision === 'show' ? 'shown' : decision === 'reject' ? 'rejected' : null;
    const p = z.object({ seen: z.string().length(32) }).safeParse(body); // the text that was on the screen: a later edit needs a new check
    if (!t || !status || !p.success) throw new BadRequestException();
    if (!(await this.db.query(`UPDATE ${t} SET status=$2, decided_by=$3, decided_at=now() WHERE id=$1 AND status IN ('pending','shown') AND md5(title || coalesce(details,''))=$4`, [uuid(id), status, req.user.id, p.data.seen])).rowCount) throw new NotFoundException('This text was changed or taken back. Please load the page again.');
    await audit(this.db, req.user.id, `listing_${status}`, t, id, {}, req.ip);
    return { ok: true, status };
  }

  /** One open reminder a day, however many texts wait. */
  private async tellOwner() {
    await this.db.query(`INSERT INTO owner_actions (kind, title, reason, service, created_by, dedupe_key, recommended_response)
      VALUES ('other','Public listings are waiting for a check','A buyer or supplier asked us to show a text on the site. It stays hidden until it is approved.','rfq','listings',$1,'Admin, Procurement, Public listings: check that the text is real, lawful and names nobody, then Show or Reject.') ON CONFLICT (dedupe_key) DO NOTHING`, [`listings-${new Date().toISOString().slice(0, 10)}`]);
  }
}
