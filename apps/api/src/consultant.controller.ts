/**
 * Sales and import consultant programme (owner 21 Dec 2026). Public sign-up (free, accepts the consultant terms) gives a code;
 * RFQs posted with ?ref=CODE are linked to the consultant. The owner verifies consultants in Admin → Procurement. Each share is
 * agreed in writing per deal (owner card 21 Dec: no fixed %); payouts are made and approved by the
 * founder, never by code here.
 */
import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards, BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { sendMail, smtpConfig } from '@gacp/db';
import { CONSULTANT_TERMS, consultantTermsText, CONSULTANT_CODE, isServedCountry } from '@gacp/core';
import { InjectPool } from './db.js';
import { AdminGuard, audit, type SessionUser } from './auth.js';
import { utmTag } from './utm.js';
import { loadBuyer } from './account.controller.js';

const FORM_LIMIT = { default: { limit: 5, ttl: 60_000 } };
const site = () => (process.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '');
const brand = () => process.env.BRAND_NAME ?? 'BuySense';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
export function newConsultantCode(): string { const b = randomBytes(8); return Array.from(b, (x) => ALPHABET[x % ALPHABET.length]).join(''); }

@Controller()
export class ConsultantController {
  constructor(@InjectPool() private db: pg.Pool) {}

  @Get('consultants/terms')
  terms() { return consultantTermsText(); }

  /**
   * A partner's own results (owner 31 Dec 2026, referral dashboard). Only for the signed-in account with the same, confirmed email.
   * Stages and countries only: a client's text, name and price stay private.
   */
  @Get('consultants/mine')
  async mine(@Req() req: Request) {
    const u = await loadBuyer(this.db, req); if (!u) throw new UnauthorizedException('Please sign in.');
    const c = (await this.db.query(`SELECT id, code, name, status FROM consultant_accounts WHERE email=$1 AND status IN ('pending','verified','suspended')`, [u.email])).rows[0];
    if (!c) return { partner: null };
    const requests = (await this.db.query(`SELECT r.created_at "sentAt", trim(r.country_code) country, r.confirmed_at IS NOT NULL confirmed, r.active AND r.expires_at > now() open,
        (SELECT count(*)::int FROM rfq_quotes q WHERE q.request_id=r.id AND q.status IN ('submitted','accepted') AND q.our_approved_at IS NOT NULL) quotes, EXISTS (SELECT 1 FROM rfq_quotes q WHERE q.request_id=r.id AND q.status='accepted') chosen
      FROM shopping_requests r WHERE r.consultant_id=$1 ORDER BY r.created_at DESC LIMIT 200`, [c.id])).rows
      .map((r) => ({ sentAt: r.sentAt, country: r.country, quotes: r.quotes, stage: r.chosen ? 'quote chosen' : !r.confirmed ? 'waiting for the client to confirm by email' : !r.open ? 'closed' : r.quotes ? 'quotes received' : 'searching suppliers' }));
    const written = Number((await this.db.query(`SELECT count(*) n FROM customer_enquiries WHERE consultant_id=$1`, [c.id])).rows[0].n);
    return { partner: { name: c.name, code: c.code, status: c.status }, link: `${site()}/rfq/new?ref=${c.code}`, requests, written };
  }

  @Post('consultants') @HttpCode(201) @Throttle(FORM_LIMIT)
  async signUp(@Body() body: unknown) {
    const p = z.object({
      name: z.string().trim().min(2).max(120), company: z.string().trim().max(200).optional(), email: z.string().trim().toLowerCase().email().max(254),
      country: z.string().trim().toUpperCase().refine(isServedCountry).optional(), website: z.string().trim().url().max(300).refine((u) => /^https?:\/\//.test(u)).optional(),
      speciality: z.string().trim().max(500).optional(), acceptTerms: z.literal(true), termsVersion: z.literal(CONSULTANT_TERMS.version),
      utmSource: z.string().max(200).optional(), utmCampaign: z.string().max(200).optional(), // link tags only
      hp: z.string().max(0).optional(), // honeypot
    }).safeParse(body);
    if (p.error?.issues.some((i) => i.path[0] === 'country')) throw new BadRequestException('Please choose your country from the list, or leave it empty.');
    if (!p.success) throw new BadRequestException('Please give your name and a valid email, and accept the consultant terms.');
    const d = p.data;
    const existing = (await this.db.query(`SELECT code, status FROM consultant_accounts WHERE email=$1`, [d.email])).rows[0];
    if (existing) return { ok: true, alreadyRegistered: true }; // never reveal the code to whoever types someone's email
    let code = newConsultantCode();
    for (let i = 0; i < 3 && (await this.db.query(`SELECT 1 FROM consultant_accounts WHERE code=$1`, [code])).rowCount; i++) code = newConsultantCode();
    const row = (await this.db.query(`INSERT INTO consultant_accounts (code, name, company, email, country_code, website, speciality, terms_version, utm_source, utm_campaign)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`, [code, d.name, d.company || null, d.email, d.country ?? null, d.website ?? null, d.speciality || null, CONSULTANT_TERMS.version, utmTag(d.utmSource), utmTag(d.utmCampaign)])).rows[0];
    await this.db.query(`INSERT INTO owner_actions (kind, title, reason, service, created_by, dedupe_key, recommended_response)
      VALUES ('authorisation',$1,$2,'consultants','consultant_portal',$3,$4) ON CONFLICT (dedupe_key) DO NOTHING`,
      [`New consultant to verify: ${d.name}${d.company ? ` (${d.company})` : ''}`, `${d.email} · ${d.country ?? '-'} · ${d.website ?? 'no website'}\n${d.speciality ?? ''}`.slice(0, 1900),
        `consultant-verify-${row.id}`, 'Check their website or LinkedIn, then press Verify in Admin → Procurement → Consultants. Their RFQs are already linked to them.']);
    if (smtpConfig(process.env)) await sendMail(this.db, process.env, { kind: 'consultant_notice', to: d.email, relatedId: row.id,
      subject: `Welcome to ${brand()}: your consultant code ${code}`,
      text: `Hello ${d.name},\n\nThank you for joining the **${brand()} consultant programme**.\n\n**Your code: ${code}**\n\n**How it works**\n- Send your clients' needs with your own RFQ link (below), or, with no formal RFQ, just describe the requirement at ${site()}/partners/consultants#requirement or email it to info@buysense.online with your code.\n- We start searching right away and send what we've found within 24-48 hours; quotes follow as suppliers reply, compared by landed cost.\n- When a deal from your client completes, you earn **a share of ${brand()}'s fee, agreed with you in writing for that deal**. Your client never pays more.\n\n[[Send a client request|${site()}/rfq/new?ref=${code}]]\n\nWe will check your details and confirm by email. Your requests count from today.\n\n--\n${brand()} · info@buysense.online · ${site().replace(/^https?:\/\//, '')}\nTerms: ${site()}/partners/consultants#terms` }).catch(() => null);
    return { ok: true, code };
  }

  /**
   * Owner 21 Dec: consultants can send a client's requirement as plain text when there's no formal RFQ (no quantity or price
   * needed). It goes to the support inbox for A41 and the team, linked to the consultant. The acknowledgement goes only to the
   * consultant's registered email, so the form can't be used to email strangers.
   */
  @Post('consultants/requirement') @HttpCode(201) @Throttle(FORM_LIMIT)
  async requirement(@Body() body: unknown) {
    const p = z.object({
      code: z.string().trim().toUpperCase().regex(CONSULTANT_CODE), requirement: z.string().trim().min(10).max(5000),
      client: z.string().trim().max(200).optional(), country: z.string().trim().toUpperCase().refine(isServedCountry).optional(), hp: z.string().max(0).optional(),
    }).safeParse(body);
    if (p.error?.issues.some((i) => i.path[0] === 'country')) throw new BadRequestException('Please choose the delivery country from the list, or leave it empty.');
    if (!p.success) throw new BadRequestException('Please give your consultant code and describe the requirement (at least a sentence).');
    const c = (await this.db.query(`SELECT id, name, email, code FROM consultant_accounts WHERE code=$1 AND status IN ('pending','verified')`, [p.data.code])).rows[0];
    if (!c) throw new BadRequestException('That consultant code was not found. Check the code in your welcome email.');
    const today = Number((await this.db.query(`SELECT count(*) n FROM customer_enquiries WHERE consultant_id=$1 AND created_at > now() - interval '24 hours'`, [c.id])).rows[0].n);
    if (today >= 20) throw new BadRequestException('You have sent 20 requirements today. Please send more tomorrow, or email info@buysense.online or WhatsApp +91 91515 54418.');
    const text = ['Client requirement from consultant (no RFQ form)', `Consultant: ${c.name} (${c.code}) <${c.email}>`, `Client: ${p.data.client || '-'}`, `Deliver to: ${p.data.country || '-'}`, '', p.data.requirement].join('\n');
    const enq = (await this.db.query(`INSERT INTO customer_enquiries (email, subject, body, consultant_id) VALUES ($1,$2,$3,$4) RETURNING id`,
      [c.email, `Requirement via consultant ${c.code}: ${p.data.requirement.replace(/\s+/g, ' ').slice(0, 90)}`, text, c.id])).rows[0].id;
    await this.db.query(`INSERT INTO agent_tasks (agent_code, created_by, kind, dedupe_key) VALUES ('A41','api','run_now',$1) ON CONFLICT (dedupe_key) DO NOTHING`, [`a41-enquiry:${enq}`]);
    if (smtpConfig(process.env)) await sendMail(this.db, process.env, { kind: 'consultant_notice', to: c.email, relatedId: enq,
      subject: `${brand()}: we received your client's requirement`,
      text: `Hello ${c.name},\n\nWe received this requirement${p.data.client ? ` for **${p.data.client}**` : ''}:\n\n${p.data.requirement.slice(0, 1500)}\n\n**What happens next**\n- We start searching right away and send what we've found within **24-48 hours**; quotes follow as suppliers reply, compared by landed cost.\n- If we need details (quantity, specs, delivery), we reply to this email.\n- Your share for any deal is agreed with you in writing before it closes.\n\n--\n${brand()} · info@buysense.online` }).catch(() => null);
    return { ok: true, id: enq };
  }
}

@Controller('admin')
@UseGuards(AdminGuard)
export class ConsultantAdminController {
  constructor(@InjectPool() private db: pg.Pool) {}

  @Get('consultants')
  async list() {
    return (await this.db.query(`SELECT c.id, c.code, c.name, c.company, c.email, c.country_code, c.website, c.speciality, c.status, c.status_note, c.terms_version, c.created_at,
        (SELECT count(*)::int FROM shopping_requests r WHERE r.consultant_id=c.id) rfqs,
        (SELECT count(*)::int FROM shopping_requests r WHERE r.consultant_id=c.id AND r.confirmed_at IS NOT NULL) rfqs_confirmed,
        (SELECT count(*)::int FROM customer_enquiries q WHERE q.consultant_id=c.id) requirements
      FROM consultant_accounts c ORDER BY c.created_at DESC LIMIT 500`)).rows;
  }

  @Post('consultants/:id/:decision') @HttpCode(200)
  async decide(@Param('id') id: string, @Param('decision') decision: string, @Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    // Owner 24 Dec 2026: pause (suspend), resume, or remove for good. Removing keeps their RFQs and enquiries on record.
    const status = ({ verify: 'verified', reject: 'rejected', suspend: 'suspended', resume: 'verified', remove: 'removed' } as Record<string, string>)[decision];
    if (!z.string().uuid().safeParse(id).success || !status) throw new BadRequestException();
    const note = z.object({ note: z.string().trim().max(1000).optional() }).parse(body ?? {}).note ?? '';
    if (decision === 'verify' && note.length < 5) throw new BadRequestException('Write what you checked (e.g. website, LinkedIn, call) before verifying.');
    if (decision === 'remove' && note.length < 5) throw new BadRequestException('Write why this consultant is removed (at least 5 characters).');
    const cur = (await this.db.query(`SELECT status FROM consultant_accounts WHERE id=$1`, [id])).rows[0];
    if (!cur) throw new NotFoundException();
    if (cur.status === 'removed') throw new BadRequestException('This consultant was removed. Removing is final.');
    if (decision === 'resume' && cur.status !== 'suspended') throw new BadRequestException('Only a paused (suspended) consultant can be resumed.');
    const c = (await this.db.query(`UPDATE consultant_accounts SET status=$2, status_note=coalesce($3, status_note), decided_at=now() WHERE id=$1 RETURNING id, name, email, code`, [id, status, note || null])).rows[0];
    if (!c) throw new NotFoundException();
    await this.db.query(`UPDATE owner_actions SET status='done', resolved_at=now() WHERE dedupe_key=$1 AND status IN ('open','in_progress')`, [`consultant-verify-${id}`]);
    await audit(this.db, req.user.id, `consultant_${decision}`, 'consultant_account', id, { note }, req.ip);
    if (decision === 'verify' && smtpConfig(process.env)) await sendMail(this.db, process.env, { kind: 'consultant_notice', to: c.email, relatedId: id,
      subject: `${brand()}: your consultant account is verified`,
      text: `Hello ${c.name},\n\nYour ${brand()} consultant account is **verified**. Your code is **${c.code}**.\n\n[[Send a client request|${site()}/rfq/new?ref=${c.code}]]\n\n--\n${brand()} · info@buysense.online` }).catch(() => null);
    return { ok: true, status };
  }
}

/** The consultant for an RFQ's ?ref= code (pending or verified; never rejected or suspended). */
export async function consultantForCode(db: pg.Pool, code: unknown): Promise<string | null> {
  const c = String(code ?? '').trim().toUpperCase();
  if (!CONSULTANT_CODE.test(c)) return null;
  return (await db.query(`SELECT id FROM consultant_accounts WHERE code=$1 AND status IN ('pending','verified')`, [c])).rows[0]?.id ?? null;
}
