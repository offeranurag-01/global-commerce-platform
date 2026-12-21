/**
 * Sales and import consultant programme (owner 21 Dec 2026). Public sign-up (free, accepts the consultant terms) gives a code;
 * RFQs posted with ?ref=CODE are linked to the consultant. The owner verifies consultants in Admin → Procurement. Shares are
 * worked out from fees BuySense actually received (consultantShare in @gacp/core); payouts are made and approved by the
 * founder, never by code here.
 */
import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards, BadRequestException, NotFoundException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type pg from 'pg';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { sendMail, smtpConfig } from '@gacp/db';
import { CONSULTANT_TERMS, consultantTermsText, CONSULTANT_CODE, isCountryCode } from '@gacp/core';
import { InjectPool } from './db.js';
import { AdminGuard, audit, type SessionUser } from './auth.js';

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

  @Post('consultants') @HttpCode(201) @Throttle(FORM_LIMIT)
  async signUp(@Body() body: unknown) {
    const p = z.object({
      name: z.string().trim().min(2).max(120), company: z.string().trim().max(200).optional(), email: z.string().trim().toLowerCase().email().max(254),
      country: z.string().trim().toUpperCase().refine(isCountryCode).optional(), website: z.string().trim().url().max(300).refine((u) => /^https?:\/\//.test(u)).optional(),
      speciality: z.string().trim().max(500).optional(), acceptTerms: z.literal(true), termsVersion: z.literal(CONSULTANT_TERMS.version),
      hp: z.string().max(0).optional(), // honeypot
    }).safeParse(body);
    if (!p.success) throw new BadRequestException('Please give your name and a valid email, and accept the consultant terms.');
    const d = p.data;
    const existing = (await this.db.query(`SELECT code, status FROM consultant_accounts WHERE email=$1`, [d.email])).rows[0];
    if (existing) return { ok: true, alreadyRegistered: true }; // never reveal the code to whoever types someone's email
    let code = newConsultantCode();
    for (let i = 0; i < 3 && (await this.db.query(`SELECT 1 FROM consultant_accounts WHERE code=$1`, [code])).rowCount; i++) code = newConsultantCode();
    const row = (await this.db.query(`INSERT INTO consultant_accounts (code, name, company, email, country_code, website, speciality, terms_version)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`, [code, d.name, d.company || null, d.email, d.country ?? null, d.website ?? null, d.speciality || null, CONSULTANT_TERMS.version])).rows[0];
    await this.db.query(`INSERT INTO owner_actions (kind, title, reason, service, created_by, dedupe_key, recommended_response)
      VALUES ('authorisation',$1,$2,'consultants','consultant_portal',$3,$4) ON CONFLICT (dedupe_key) DO NOTHING`,
      [`New consultant to verify: ${d.name}${d.company ? ` (${d.company})` : ''}`, `${d.email} · ${d.country ?? '-'} · ${d.website ?? 'no website'}\n${d.speciality ?? ''}`.slice(0, 1900),
        `consultant-verify-${row.id}`, 'Check their website or LinkedIn, then press Verify in Admin → Procurement → Consultants. Their RFQs are already linked to them.']);
    const share = `${Math.round(CONSULTANT_TERMS.share * 100)}%`;
    if (smtpConfig(process.env)) await sendMail(this.db, process.env, { kind: 'consultant_notice', to: d.email, relatedId: row.id,
      subject: `Welcome to ${brand()}: your consultant code ${code}`,
      text: `Hello ${d.name},\n\nThank you for joining the **${brand()} consultant programme**.\n\n**Your code: ${code}**\n\n**How it works**\n- Send your clients' purchase or import needs with your own link (below), or email them to info@buysense.online with your code.\n- We aim to send supplier quotes within 72 hours, compared by landed cost.\n- When a deal from your client completes, you earn **${share} of the fee ${brand()} receives**, for ${CONSULTANT_TERMS.months} months from that client's first request.\n\n[[Send a client request|${site()}/rfq/new?ref=${code}]]\n\nWe will check your details and confirm by email. Your requests count from today.\n\n--\n${brand()} · info@buysense.online · ${site().replace(/^https?:\/\//, '')}\nTerms: ${site()}/partners/consultants#terms` }).catch(() => null);
    return { ok: true, code };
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
        (SELECT count(*)::int FROM shopping_requests r WHERE r.consultant_id=c.id AND r.confirmed_at IS NOT NULL) rfqs_confirmed
      FROM consultant_accounts c ORDER BY c.created_at DESC LIMIT 500`)).rows;
  }

  @Post('consultants/:id/:decision') @HttpCode(200)
  async decide(@Param('id') id: string, @Param('decision') decision: string, @Body() body: unknown, @Req() req: { user: SessionUser; ip?: string }) {
    const status = ({ verify: 'verified', reject: 'rejected', suspend: 'suspended' } as Record<string, string>)[decision];
    if (!z.string().uuid().safeParse(id).success || !status) throw new BadRequestException();
    const note = z.object({ note: z.string().trim().max(1000).optional() }).parse(body ?? {}).note ?? '';
    if (status === 'verified' && note.length < 5) throw new BadRequestException('Write what you checked (e.g. website, LinkedIn, call) before verifying.');
    const c = (await this.db.query(`UPDATE consultant_accounts SET status=$2, status_note=$3, decided_at=now() WHERE id=$1 RETURNING id, name, email, code`, [id, status, note || null])).rows[0];
    if (!c) throw new NotFoundException();
    await this.db.query(`UPDATE owner_actions SET status='done', resolved_at=now() WHERE dedupe_key=$1 AND status IN ('open','in_progress')`, [`consultant-verify-${id}`]);
    await audit(this.db, req.user.id, `consultant_${decision}`, 'consultant_account', id, { note }, req.ip);
    if (status === 'verified' && smtpConfig(process.env)) await sendMail(this.db, process.env, { kind: 'consultant_notice', to: c.email, relatedId: id,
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
