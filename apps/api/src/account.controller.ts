/**
 * Buyer accounts (S18; owner request 17 Dec 2026).
 * - Sign-up with a profile. The account is only created after the buyer types the 6-digit code emailed to them.
 * - Login = email + password, then a 6-digit code emailed to them (every time).
 * - Forgot password = emailed code, then a new password; all other buyer sessions end.
 * - Dashboard data: profile, orders (matched to the verified email), saved addresses, price alerts, vouchers/referral code.
 *
 * Security: codes are random, stored only as an HMAC, expire in 10 minutes, allow 5 tries, and are rate-limited per email
 * and per IP. Buyer sessions use their own cookie (`bsid`) and session kind, and staff (admin) accounts cannot use any of
 * these routes, so a mailbox takeover can never reset an admin password. Responses do not reveal whether an email has an
 * account, except after a correct password. No payment or refund actions live here.
 */
import { Body, Controller, Delete, Get, HttpCode, HttpException, HttpStatus, Param, Patch, Post, Req, Res,
  BadRequestException, ForbiddenException, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { ipHash, recordSecurityEvent, sendMail, smtpConfig } from '@gacp/db';
import { InjectPool } from './db.js';
import { audit } from './auth.js';
import { AFFILIATE_TERMS, isServedCountry } from '@gacp/core';
import { joinAffiliate, plainName, sendWelcome } from './affiliate-accounts.js';
import { decrypt, encrypt, hashPassword, newToken, sha256, verifyPassword } from './security.js';

export const BUYER_COOKIE = 'bsid';
const HINT_COOKIE = 'bs_in';
const BUYER_SESSION_DAYS = Number(process.env.BUYER_SESSION_DAYS ?? 30);
const CODE_MINUTES = 10;
const CODE_TRIES = 5;
const RESEND_SECONDS = 60;
const SENDS_PER_CHALLENGE = 3;
const CODES_PER_EMAIL_PER_HOUR = Number(process.env.ACCOUNT_CODES_PER_EMAIL_PER_HOUR ?? 6);
const CODES_PER_HOUR_SITEWIDE = Number(process.env.ACCOUNT_CODES_PER_HOUR ?? 120);
const LOGIN_LOCK_AFTER = Number(process.env.LOGIN_LOCK_AFTER ?? 10);
const MIN_PASSWORD = 8;
const AUTH_LIMIT = { default: { limit: Number(process.env.AUTH_RATE_LIMIT_PER_MINUTE ?? 10), ttl: 60_000 } };
const DUMMY_HASH = 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

type Purpose = 'signup' | 'login' | 'reset';
export interface BuyerUser { id: string; email: string; sessionId: string }

const brand = () => process.env.BRAND_NAME ?? 'BuySense';
const site = () => (process.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '');
const codeHash = (challengeId: string, code: string) =>
  createHmac('sha256', process.env.APP_ENCRYPTION_KEY ?? process.env.CRON_SECRET ?? 'buysense-otp').update(`${challengeId}:${code}`).digest('hex');
const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

const Email = z.string().trim().toLowerCase().email().max(254);
const Password = z.string().min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters.`).max(200);
const Name = z.string().trim().min(1).max(120);
const Phone = z.string().trim().regex(/^\+?[0-9 ()-]{6,20}$/, 'Enter a valid phone number.').optional().or(z.literal(''));
const Country = z.string().regex(/^[A-Z]{2}$/);
const CHOOSE_COUNTRY = 'Please choose your country from the list.';
const Challenge = z.object({ challengeId: z.string().uuid(), code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.') });
const Address = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  name: z.string().trim().min(1).max(120), line1: z.string().trim().min(1).max(200), line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(1).max(100), region: z.string().trim().max(100).optional(), postalCode: z.string().trim().max(20),
  country: Country, phone: Phone, isDefault: z.boolean().optional(),
});

function bad(e: z.ZodError): never { throw new BadRequestException(e.issues[0]?.message && !e.issues[0].message.startsWith('Invalid') ? e.issues[0].message : 'Please check the form and try again.'); }

export async function loadBuyer(db: pg.Pool, req: Request): Promise<BuyerUser | null> {
  const t = req.cookies?.[BUYER_COOKIE] as string | undefined;
  if (!t || t.length > 100) return null;
  const r = await db.query(`SELECT s.id sid, u.id, u.email FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=$1 AND s.kind='buyer' AND s.revoked_at IS NULL AND s.expires_at > now() AND u.deleted_at IS NULL AND NOT u.is_admin`, [sha256(t)]);
  const row = r.rows[0];
  return row ? { id: row.id, email: row.email, sessionId: row.sid } : null;
}

/** What someone registers as (owner 21 Dec 2026), and where they go right after sign-up. */
export const REGISTERING_AS = ['customer', 'business', 'supplier', 'consultant', 'affiliate'] as const;
const NEXT_STEP: Record<string, string | null> = { customer: null, business: '/rfq/new', supplier: '/supplier', consultant: '/partners/consultants', affiliate: '/affiliates/me' };

@Controller('account')
export class AccountController {
  constructor(@InjectPool() private db: pg.Pool) {}

  // ───────────── one-time codes ─────────────
  private async sendCode(purpose: Purpose, email: string, opts: { userId?: string | null; payload?: unknown; send: boolean; ip?: string }) {
    if (!smtpConfig(process.env)) throw new ServiceUnavailableException('We cannot send email codes right now. Please try again later or contact us.');
    const perEmail = Number((await this.db.query(`SELECT count(*) n FROM email_otps WHERE email=$1 AND created_at > now() - interval '1 hour'`, [email])).rows[0].n);
    if (perEmail >= CODES_PER_EMAIL_PER_HOUR) throw new HttpException('Too many codes for this email. Please wait an hour and try again.', HttpStatus.TOO_MANY_REQUESTS);
    const sitewide = Number((await this.db.query(`SELECT count(*) n FROM email_log WHERE kind='account_code' AND sent_at > now() - interval '1 hour'`)).rows[0].n);
    if (sitewide >= CODES_PER_HOUR_SITEWIDE) throw new ServiceUnavailableException('Sign-in is busy right now. Please try again in a few minutes.');
    const id = (await this.db.query(`INSERT INTO email_otps (purpose, email, user_id, payload, expires_at, ip_hash)
      VALUES ($1,$2,$3,$4, now() + make_interval(mins => $5), $6) RETURNING id`,
      [purpose, email, opts.userId ?? null, opts.payload == null ? null : encrypt(JSON.stringify(opts.payload)), CODE_MINUTES, ipHash(opts.ip)])).rows[0].id as string;
    if (opts.send) await this.mailCode(id, purpose, email);
    return id;
  }

  private async mailCode(id: string, purpose: Purpose, email: string) {
    const code = newCode();
    await this.db.query(`UPDATE email_otps SET code_hash=$2, attempts=0, last_sent_at=now(), expires_at=now() + make_interval(mins => $3) WHERE id=$1`, [id, codeHash(id, code), CODE_MINUTES]);
    const what = purpose === 'signup' ? 'finish creating your account' : purpose === 'login' ? 'sign in' : 'reset your password';
    const sent = await sendMail(this.db, process.env, { kind: 'account_code', to: email, relatedId: id,
      subject: purpose === 'reset' ? `Reset your ${brand()} password` : `${code} is your ${brand()} code`,
      // Owner 21 Dec: a password reset email carries a link that opens our own set-new-password page. The code
      // rides in the URL fragment, which browsers never send to a server or in a Referer header.
      text: [...(purpose === 'reset'
        ? [`Someone asked to reset the password for your ${brand()} account.`, '', `[[Set a new password|${site()}/account/reset#c=${id}&k=${code}]]`, '',
           `The link opens ${site().replace(/^https?:\/\//, '')} and works for ${CODE_MINUTES} minutes. You can also type this code on the reset page: **${code}**`, '']
        : [`Your ${brand()} code is: ${code}`, '', `Enter it on the website to ${what}. It expires in ${CODE_MINUTES} minutes.`, '']),
        `Never share this code. ${brand()} will never ask for it by phone, chat or email.`,
        `If you did not ask for it, someone may have typed your email by mistake; you can ignore this email.`, '', brand()].join('\n') });
    if (sent.status !== 'sent') throw new ServiceUnavailableException('We could not send the email code. Please try again in a few minutes.');
  }

  /** Checks a code; returns the challenge row once (marks it used). */
  private async checkCode(body: unknown, purpose: Purpose) {
    const p = Challenge.safeParse(body); if (!p.success) bad(p.error);
    const r = (await this.db.query(`UPDATE email_otps SET attempts = attempts + 1
      WHERE id=$1 AND purpose=$2 AND used_at IS NULL RETURNING id, email, user_id, payload, code_hash, attempts, expires_at`, [p.data.challengeId, purpose])).rows[0];
    if (!r) throw new BadRequestException('This code is no longer valid. Please start again.');
    if (new Date(r.expires_at).getTime() < Date.now()) throw new BadRequestException('This code has expired. Ask for a new one.');
    if (r.attempts > CODE_TRIES) throw new HttpException('Too many wrong codes. Ask for a new code.', HttpStatus.TOO_MANY_REQUESTS);
    const expected = Buffer.from(r.code_hash ?? '0'.repeat(64), 'hex'); const got = Buffer.from(codeHash(r.id, p.data.code), 'hex');
    if (!r.code_hash || expected.length !== got.length || !timingSafeEqual(expected, got)) throw new BadRequestException(`That code is not right. ${Math.max(0, CODE_TRIES - r.attempts)} tries left.`);
    const used = await this.db.query(`UPDATE email_otps SET used_at=now() WHERE id=$1 AND used_at IS NULL`, [r.id]);
    if (!used.rowCount) throw new BadRequestException('This code was already used. Please start again.');
    return { email: r.email as string, userId: r.user_id as string | null, payload: r.payload ? JSON.parse(decrypt(r.payload)) : null };
  }

  private async startSession(userId: string, req: Request, res: Response) {
    const { token, hash } = newToken();
    await this.db.query(`INSERT INTO sessions (user_id, token_hash, kind, mfa_verified, ip, user_agent, expires_at) VALUES ($1,$2,'buyer',true,$3,$4, now() + make_interval(days => $5))`,
      [userId, hash, req.ip ?? null, req.headers['user-agent']?.slice(0, 300) ?? null, BUYER_SESSION_DAYS]);
    res.cookie(BUYER_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: BUYER_SESSION_DAYS * 86400_000, path: '/' });
    // Not a secret: only tells the page header to show "My account" instead of "Sign in" without an API call.
    res.cookie(HINT_COOKIE, '1', { httpOnly: false, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: BUYER_SESSION_DAYS * 86400_000, path: '/' });
  }

  private async me(req: Request): Promise<BuyerUser> {
    const u = await loadBuyer(this.db, req);
    if (!u) throw new UnauthorizedException('Please sign in.');
    return u;
  }

  @Post('code/resend') @HttpCode(200) @Throttle(AUTH_LIMIT)
  async resend(@Body() body: unknown) {
    const p = z.object({ challengeId: z.string().uuid() }).safeParse(body); if (!p.success) throw new BadRequestException('Please start again.');
    const r = (await this.db.query(`SELECT id, purpose, email, code_hash, sends, last_sent_at, used_at, created_at FROM email_otps WHERE id=$1`, [p.data.challengeId])).rows[0];
    if (!r || r.used_at || Date.now() - new Date(r.created_at).getTime() > 3600_000) throw new BadRequestException('Please start again.');
    const wait = RESEND_SECONDS - Math.floor((Date.now() - new Date(r.last_sent_at).getTime()) / 1000);
    if (wait > 0) throw new HttpException(`Please wait ${wait} seconds before asking for another code.`, HttpStatus.TOO_MANY_REQUESTS);
    if (r.sends >= SENDS_PER_CHALLENGE) throw new HttpException('No more codes for this attempt. Please start again.', HttpStatus.TOO_MANY_REQUESTS);
    await this.db.query(`UPDATE email_otps SET sends = sends + 1, last_sent_at=now() WHERE id=$1`, [r.id]);
    // No code was ever sent for an unknown email (forgot password) — keep it that way, but answer the same.
    if (r.code_hash) await this.mailCode(r.id, r.purpose, r.email);
    return { status: 'sent', resendAfterSeconds: RESEND_SECONDS };
  }

  // ───────────── sign-up ─────────────
  @Post('signup') @HttpCode(200) @Throttle(AUTH_LIMIT)
  async signup(@Body() body: unknown, @Req() req: Request) {
    const p = z.object({ name: Name, email: Email, password: Password, country: Country, phone: Phone,
      marketing: z.boolean().optional(), website: z.string().max(0).optional(),
      registeringAs: z.enum(REGISTERING_AS).optional(),
      affiliateChannel: z.string().trim().max(300).optional(), acceptAffiliateTerms: z.boolean().optional(), affiliateTermsVersion: z.string().max(40).optional() }).safeParse(body); // owner 21 Dec: "registering as" dropdown
    if (!p.success) bad(p.error);
    const d = p.data;
    if (d.registeringAs === 'affiliate' && !(d.acceptAffiliateTerms && d.affiliateTermsVersion === AFFILIATE_TERMS.version)) throw new BadRequestException('Please accept the affiliate terms.');
    // Any country we work with, not only those the shop has prices for (27 Dec 2026).
    if (!isServedCountry(d.country)) throw new BadRequestException(CHOOSE_COUNTRY);
    const existing = (await this.db.query(`SELECT id, is_admin FROM users WHERE lower(email)=$1 AND deleted_at IS NULL`, [d.email])).rows[0];
    if (existing) {
      // Same answer as a new sign-up; the owner of the address gets a note instead of a code.
      const id = await this.sendCode('signup', d.email, { send: false, ip: req.ip });
      if (!existing.is_admin) await sendMail(this.db, process.env, { kind: 'account_notice', to: d.email, relatedId: id,
        subject: `You already have a ${brand()} account`,
        text: [`Someone (hopefully you) tried to create a ${brand()} account with this email, but you already have one.`, '',
          `Sign in: ${site()}/account/login`, `Forgot your password? ${site()}/account/forgot`, ...(d.registeringAs === 'affiliate' ? [`To join as an affiliate, sign in first and then open ${site()}/affiliates/me`] : []), '', `If this was not you, you can ignore this email.`, '', brand()].join('\n') });
      return { challengeId: id, resendAfterSeconds: RESEND_SECONDS };
    }
    const passwordHash = await hashPassword(d.password, MIN_PASSWORD);
    const id = await this.sendCode('signup', d.email, { send: true, ip: req.ip,
      payload: { name: d.name, passwordHash, country: d.country, phone: d.phone || null, marketing: !!d.marketing, registeringAs: d.registeringAs ?? 'customer', affiliateChannel: d.affiliateChannel || null } });
    return { challengeId: id, resendAfterSeconds: RESEND_SECONDS };
  }

  @Post('signup/verify') @HttpCode(200) @Throttle(AUTH_LIMIT)
  async signupVerify(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const c = await this.checkCode(body, 'signup');
    if (!c.payload) throw new BadRequestException('That code is not right.');
    const d = c.payload as { name: string; passwordHash: string; country: string; phone: string | null; marketing: boolean; registeringAs?: string; affiliateChannel?: string | null };
    const currency = (await this.db.query(`SELECT currency_code FROM countries WHERE code=$1`, [d.country])).rows[0]?.currency_code ?? null;
    let userId: string;
    try {
      userId = (await this.db.query(`INSERT INTO users (email, password_hash, display_name, country_code, currency_code, phone, email_verified_at, is_admin, registered_as)
        VALUES ($1,$2,$3,$4,$5,$6, now(), false, $7) RETURNING id`, [c.email, d.passwordHash, d.name, d.country, currency, d.phone,
        (REGISTERING_AS as readonly string[]).includes(d.registeringAs ?? '') ? d.registeringAs : 'customer'])).rows[0].id;
    } catch (e) {
      if ((e as { code?: string }).code === '23505') throw new BadRequestException('An account with this email already exists. Please sign in.');
      throw e;
    }
    // Orders placed earlier with this (now verified) email belong to the new account.
    await this.db.query(`UPDATE orders SET user_id=$1 WHERE user_id IS NULL AND lower(email::text)=$2`, [userId, c.email]);
    if (d.marketing) await this.db.query(`INSERT INTO marketing_consent (email, user_id, channel, status, source, ip) VALUES ($1,$2,'email','opted_in','account_signup',$3)
      ON CONFLICT (email, channel) DO UPDATE SET status='opted_in', user_id=EXCLUDED.user_id, source=EXCLUDED.source, changed_at=now()`, [c.email, userId, req.ip ?? null]);
    await audit(this.db, userId, 'buyer_signup', 'user', userId, undefined, req.ip);
    // The email is proved by the code, so an affiliate who joined earlier with the form keeps their code and results.
    if (d.registeringAs === 'affiliate') await joinAffiliate(this.db, { name: plainName(d.name), email: c.email, country: d.country, channel: d.affiliateChannel })
      .then((j) => (j?.created ? sendWelcome(this.db, j.row) : null)).catch((e) => console.error('[affiliate join at sign-up]', (e as Error).message)); // the panel offers to join again
    await this.startSession(userId, req, res);
    return { ok: true, next: NEXT_STEP[d.registeringAs ?? 'customer'] ?? null };
  }

  // ───────────── login (password + email code) ─────────────
  @Post('login') @HttpCode(200) @Throttle(AUTH_LIMIT)
  async login(@Body() body: unknown, @Req() req: Request) {
    const p = z.object({ email: Email, password: z.string().min(1).max(200) }).safeParse(body);
    if (!p.success) throw new BadRequestException('Enter your email and password.');
    const email = p.data.email;
    const fails = Number((await this.db.query(`SELECT count(*) n FROM audit_logs WHERE action='buyer_login_failed' AND lower(subject_id)=$1 AND at > now() - interval '15 minutes'`, [email])).rows[0].n);
    if (fails >= LOGIN_LOCK_AFTER) {
      if (fails === LOGIN_LOCK_AFTER) await recordSecurityEvent(this.db, { kind: 'login_locked', ipHash: ipHash(req.ip), path: '/account/login', ua: req.headers['user-agent'] ?? null, detail: { failures: fails, buyer: true } });
      await audit(this.db, 'anonymous', 'buyer_login_failed', 'user', email, { locked: true }, req.ip);
      throw new HttpException('Too many failed sign-ins for this account. Try again in 15 minutes or reset your password.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const u = (await this.db.query(`SELECT id, password_hash, is_admin FROM users WHERE lower(email)=$1 AND deleted_at IS NULL`, [email])).rows[0];
    const ok = await verifyPassword(p.data.password, u?.password_hash ?? DUMMY_HASH);
    if (!u || !ok) {
      await audit(this.db, 'anonymous', 'buyer_login_failed', 'user', email, undefined, req.ip);
      throw new UnauthorizedException('Email or password is not right.');
    }
    if (u.is_admin) throw new ForbiddenException('This is a staff account. Staff sign in at /admin. Use a different email for shopping.');
    const challengeId = await this.sendCode('login', email, { userId: u.id, send: true, ip: req.ip });
    return { challengeId, resendAfterSeconds: RESEND_SECONDS };
  }

  @Post('login/verify') @HttpCode(200) @Throttle(AUTH_LIMIT)
  async loginVerify(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const c = await this.checkCode(body, 'login');
    const u = (await this.db.query(`SELECT id, registered_as FROM users WHERE id=$1 AND deleted_at IS NULL AND NOT is_admin`, [c.userId])).rows[0];
    if (!u) throw new BadRequestException('Please start again.');
    await this.db.query(`UPDATE users SET email_verified_at=coalesce(email_verified_at, now()) WHERE id=$1`, [u.id]);
    await audit(this.db, u.id, 'buyer_login', 'user', u.id, undefined, req.ip);
    await this.startSession(u.id, req, res);
    return { ok: true, next: u.registered_as === 'affiliate' ? NEXT_STEP.affiliate : null };
  }

  // ───────────── forgot password ─────────────
  @Post('password/forgot') @HttpCode(200) @Throttle(AUTH_LIMIT)
  async forgot(@Body() body: unknown, @Req() req: Request) {
    const p = z.object({ email: Email }).safeParse(body); if (!p.success) throw new BadRequestException('Enter a valid email address.');
    const u = (await this.db.query(`SELECT id FROM users WHERE lower(email)=$1 AND deleted_at IS NULL AND NOT is_admin`, [p.data.email])).rows[0];
    // Unknown and staff emails get the same answer, but no email and a challenge that can never succeed.
    const challengeId = await this.sendCode('reset', p.data.email, { userId: u?.id ?? null, send: !!u, ip: req.ip });
    return { challengeId, resendAfterSeconds: RESEND_SECONDS };
  }

  @Post('password/reset') @HttpCode(200) @Throttle(AUTH_LIMIT)
  async reset(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const p = z.object({ password: Password }).passthrough().safeParse(body); if (!p.success) bad(p.error);
    const c = await this.checkCode(body, 'reset');
    const u = (await this.db.query(`SELECT id, email FROM users WHERE id=$1 AND deleted_at IS NULL AND NOT is_admin`, [c.userId])).rows[0];
    if (!u) throw new BadRequestException('Please start again.');
    await this.db.query(`UPDATE users SET password_hash=$2, email_verified_at=coalesce(email_verified_at, now()), updated_at=now() WHERE id=$1`, [u.id, await hashPassword(p.data.password, MIN_PASSWORD)]);
    await this.db.query(`UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL`, [u.id]);
    await audit(this.db, u.id, 'buyer_password_reset', 'user', u.id, undefined, req.ip);
    await sendMail(this.db, process.env, { kind: 'account_notice', to: u.email, relatedId: u.id, subject: `Your ${brand()} password was changed`,
      text: [`The password for your ${brand()} account was just reset.`, '', `If this was not you, reset it again at ${site()}/account/forgot and contact us at ${site()}/legal/contact.`, '', brand()].join('\n') });
    await this.startSession(u.id, req, res);
    return { ok: true };
  }

  @Post('logout') @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const u = await loadBuyer(this.db, req);
    if (u) await this.db.query(`UPDATE sessions SET revoked_at=now() WHERE id=$1`, [u.sessionId]);
    res.clearCookie(BUYER_COOKIE, { path: '/' }); res.clearCookie(HINT_COOKIE, { path: '/' });
    return { ok: true };
  }

  // ───────────── dashboard ─────────────
  @Get('me')
  async profile(@Req() req: Request) {
    const u = await this.me(req);
    const r = (await this.db.query(`SELECT u.email, u.display_name, u.phone, u.country_code, u.currency_code, u.created_at, u.registered_as,
        (SELECT status FROM marketing_consent m WHERE m.email=u.email AND m.channel='email') marketing
      FROM users u WHERE u.id=$1`, [u.id])).rows[0];
    return { email: r.email, name: r.display_name, phone: r.phone, country: r.country_code?.trim() ?? null, currency: r.currency_code?.trim() ?? null,
      memberSince: r.created_at, marketing: r.marketing === 'opted_in', registeredAs: r.registered_as ?? 'customer' };
  }

  @Patch('profile') @Throttle(AUTH_LIMIT)
  async updateProfile(@Body() body: unknown, @Req() req: Request) {
    const u = await this.me(req);
    const p = z.object({ name: Name, phone: Phone, country: Country, marketing: z.boolean().optional() }).safeParse(body); if (!p.success) bad(p.error);
    if (!isServedCountry(p.data.country)) throw new BadRequestException(CHOOSE_COUNTRY);
    const currency = (await this.db.query(`SELECT currency_code FROM countries WHERE code=$1`, [p.data.country])).rows[0]?.currency_code ?? null;
    await this.db.query(`UPDATE users SET display_name=$2, phone=$3, country_code=$4, currency_code=$5, updated_at=now() WHERE id=$1`,
      [u.id, p.data.name, p.data.phone || null, p.data.country, currency]);
    if (p.data.marketing !== undefined) await this.db.query(`INSERT INTO marketing_consent (email, user_id, channel, status, source, ip) VALUES ($1,$2,'email',$3,'account_settings',$4)
      ON CONFLICT (email, channel) DO UPDATE SET status=EXCLUDED.status, user_id=EXCLUDED.user_id, source=EXCLUDED.source, changed_at=now()`,
      [u.email, u.id, p.data.marketing ? 'opted_in' : 'opted_out', req.ip ?? null]);
    return this.profile(req);
  }

  @Post('password/change') @HttpCode(200) @Throttle(AUTH_LIMIT)
  async changePassword(@Body() body: unknown, @Req() req: Request) {
    const u = await this.me(req);
    const p = z.object({ current: z.string().min(1).max(200), password: Password }).safeParse(body); if (!p.success) bad(p.error);
    const row = (await this.db.query(`SELECT password_hash FROM users WHERE id=$1`, [u.id])).rows[0];
    if (!(await verifyPassword(p.data.current, row?.password_hash ?? DUMMY_HASH))) throw new BadRequestException('Your current password is not right.');
    await this.db.query(`UPDATE users SET password_hash=$2, updated_at=now() WHERE id=$1`, [u.id, await hashPassword(p.data.password, MIN_PASSWORD)]);
    await this.db.query(`UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND id<>$2 AND revoked_at IS NULL`, [u.id, u.sessionId]);
    await audit(this.db, u.id, 'buyer_password_changed', 'user', u.id, undefined, req.ip);
    return { ok: true };
  }

  @Get('orders')
  async orders(@Req() req: Request) {
    const u = await this.me(req);
    const orders = (await this.db.query(`SELECT o.id, o.status, o.currency_code, o.subtotal::float subtotal, o.shipping::float shipping, o.discount::float discount,
        o.total::float total, o.created_at, o.paid_at, o.shipped_at, o.delivered_at
      FROM orders o WHERE (o.user_id=$1 OR lower(o.email::text)=$2) AND NOT o.is_synthetic AND o.status <> 'created'
      ORDER BY o.created_at DESC LIMIT 100`, [u.id, u.email.toLowerCase()])).rows;
    const ids = orders.map((o) => o.id);
    const items = ids.length ? (await this.db.query(`SELECT i.order_id, i.quantity, i.unit_price::float unit_price, p.title, p.slug, again.id buy_again_offer, again.price::float current_price
      FROM order_items i JOIN offers f ON f.id=i.offer_id JOIN products p ON p.id=f.product_id
      LEFT JOIN LATERAL (SELECT o2.id, o2.price FROM offers o2 WHERE o2.product_id=p.id AND p.status='active' AND o2.status='active' AND o2.price > 0
          AND o2.model IN ('dropship','print_on_demand','digital') AND o2.availability <> 'out_of_stock' AND o2.currency_code=f.currency_code
        ORDER BY (o2.id=f.id) DESC, o2.price LIMIT 1) again ON true
      WHERE i.order_id = ANY($1::uuid[]) ORDER BY p.title`, [ids])).rows : [];
    const tracking = ids.length ? (await this.db.query(`SELECT so.order_id, t.carrier, t.tracking_number, t.tracking_url, t.status
      FROM supplier_orders so JOIN shipment_tracking t ON t.supplier_order_id=so.id WHERE so.order_id = ANY($1::uuid[])`, [ids])).rows : [];
    return orders.map((o) => ({ ...o, reference: String(o.id).slice(0, 8).toUpperCase(), currency_code: String(o.currency_code).trim(),
      items: items.filter((i) => i.order_id === o.id).map(({ order_id: _x, ...i }) => i),
      tracking: tracking.filter((t) => t.order_id === o.id && t.tracking_number).map(({ order_id: _x, ...t }) => t) }));
  }

  @Get('addresses')
  async addresses(@Req() req: Request) {
    const u = await this.me(req);
    const rows = (await this.db.query(`SELECT id, label, address_enc, is_default FROM buyer_addresses WHERE user_id=$1 ORDER BY is_default DESC, created_at`, [u.id])).rows;
    return rows.map((r) => { let a: Record<string, string> = {}; try { a = JSON.parse(decrypt(r.address_enc)); } catch { /* key rotated */ } return { id: r.id, label: r.label, isDefault: r.is_default, ...a }; });
  }

  @Post('addresses') @HttpCode(201) @Throttle(AUTH_LIMIT)
  async addAddress(@Body() body: unknown, @Req() req: Request) {
    const u = await this.me(req);
    const p = Address.safeParse(body); if (!p.success) bad(p.error);
    const n = Number((await this.db.query(`SELECT count(*) n FROM buyer_addresses WHERE user_id=$1`, [u.id])).rows[0].n);
    if (n >= 10) throw new BadRequestException('You can save up to 10 addresses. Delete one first.');
    const { label, isDefault, ...addr } = p.data;
    const makeDefault = isDefault || n === 0;
    if (makeDefault) await this.db.query(`UPDATE buyer_addresses SET is_default=false WHERE user_id=$1`, [u.id]);
    await this.db.query(`INSERT INTO buyer_addresses (user_id, label, address_enc, is_default) VALUES ($1,$2,$3,$4)`, [u.id, label, encrypt(JSON.stringify(addr)), makeDefault]);
    return this.addresses(req);
  }

  @Post('addresses/:id/default') @HttpCode(200)
  async defaultAddress(@Param('id') id: string, @Req() req: Request) {
    const u = await this.me(req);
    if (!z.string().uuid().safeParse(id).success) throw new NotFoundException();
    const own = await this.db.query(`SELECT 1 FROM buyer_addresses WHERE id=$1 AND user_id=$2`, [id, u.id]);
    if (!own.rowCount) throw new NotFoundException();
    await this.db.query(`UPDATE buyer_addresses SET is_default=(id=$1) WHERE user_id=$2`, [id, u.id]);
    return this.addresses(req);
  }

  @Delete('addresses/:id')
  async deleteAddress(@Param('id') id: string, @Req() req: Request) {
    const u = await this.me(req);
    if (!z.string().uuid().safeParse(id).success) throw new NotFoundException();
    const r = await this.db.query(`DELETE FROM buyer_addresses WHERE id=$1 AND user_id=$2`, [id, u.id]);
    if (!r.rowCount) throw new NotFoundException();
    return this.addresses(req);
  }

  @Get('alerts')
  async alerts(@Req() req: Request) {
    const u = await this.me(req);
    return (await this.db.query(`SELECT a.id, a.kind, a.target_price::float target_price, a.currency_code, a.created_at, a.last_notified_at, p.title, p.slug
      FROM price_alerts a JOIN products p ON p.id=a.product_id WHERE (a.user_id=$1 OR lower(a.email::text)=$2) AND a.active ORDER BY a.created_at DESC LIMIT 100`,
      [u.id, u.email.toLowerCase()])).rows;
  }

  @Delete('alerts/:id')
  async stopAlert(@Param('id') id: string, @Req() req: Request) {
    const u = await this.me(req);
    if (!z.string().uuid().safeParse(id).success) throw new NotFoundException();
    const r = await this.db.query(`UPDATE price_alerts SET active=false WHERE id=$1 AND (user_id=$2 OR lower(email::text)=$3)`, [id, u.id, u.email.toLowerCase()]);
    if (!r.rowCount) throw new NotFoundException();
    return this.alerts(req);
  }

  @Get('rewards')
  async rewards(@Req() req: Request) {
    const u = await this.me(req);
    const vouchers = (await this.db.query(`SELECT code, amount::float amount, currency_code, status, expires_at FROM vouchers WHERE lower(email::text)=$1 ORDER BY created_at DESC LIMIT 50`, [u.email.toLowerCase()])).rows;
    const ref = (await this.db.query(`SELECT code FROM referral_codes WHERE lower(email::text)=$1`, [u.email.toLowerCase()])).rows[0];
    return { vouchers: vouchers.map((v) => ({ ...v, currency_code: String(v.currency_code).trim() })), referralCode: ref?.code ?? null, referralLink: ref ? `${site()}/?ref=${ref.code}` : null };
  }

  /** Account deletion (S27 data deletion): needs the password. Order records are kept for tax law, unlinked from the login. */
  @Post('delete') @HttpCode(200) @Throttle(AUTH_LIMIT)
  async deleteAccount(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const u = await this.me(req);
    const p = z.object({ password: z.string().min(1).max(200) }).safeParse(body); if (!p.success) throw new BadRequestException('Enter your password.');
    const row = (await this.db.query(`SELECT password_hash FROM users WHERE id=$1`, [u.id])).rows[0];
    if (!(await verifyPassword(p.data.password, row?.password_hash ?? DUMMY_HASH))) throw new BadRequestException('Your password is not right.');
    await this.db.query(`DELETE FROM buyer_addresses WHERE user_id=$1`, [u.id]);
    await this.db.query(`UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL`, [u.id]);
    // Free the email for a future sign-up; keep the row (orders reference it).
    await this.db.query(`UPDATE users SET deleted_at=now(), email=NULL, password_hash=NULL, display_name=NULL, phone=NULL WHERE id=$1`, [u.id]);
    await audit(this.db, u.id, 'buyer_account_deleted', 'user', u.id, undefined, req.ip);
    res.clearCookie(BUYER_COOKIE, { path: '/' }); res.clearCookie(HINT_COOKIE, { path: '/' });
    return { ok: true };
  }
}
