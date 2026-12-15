import { Body, Controller, HttpCode, HttpException, HttpStatus, Injectable, Post, Req, Res, UnauthorizedException, BadRequestException, type CanActivate, type ExecutionContext, Get, ForbiddenException } from '@nestjs/common';
import type { Request, Response } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { Throttle } from '@nestjs/throttler';
import { ipHash, recordSecurityEvent } from '@gacp/db';
import { InjectPool } from './db.js';
import { verifyPassword, newToken, sha256, verifyTotp, newTotpSecret, encrypt, decrypt } from './security.js';

// Brute-force limits (S27, 15 Dec 2026). Per IP: AUTH_RATE_LIMIT_PER_MINUTE requests to login / MFA. Per account:
// LOGIN_LOCK_AFTER failed passwords in 15 min locks that email for 15 min (even from many IPs); MFA_LOCK_AFTER wrong codes
// in 15 min ends the session, so a 6-digit code cannot be guessed by retrying.
const AUTH_PER_MIN = Number(process.env.AUTH_RATE_LIMIT_PER_MINUTE ?? 10);
const LOGIN_LOCK_AFTER = Number(process.env.LOGIN_LOCK_AFTER ?? 10);
const MFA_LOCK_AFTER = Number(process.env.MFA_LOCK_AFTER ?? 5);
// Same scrypt work for unknown emails, so response time does not reveal which addresses have accounts.
const DUMMY_HASH = 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

export const SESSION_COOKIE = 'sid';
const SESSION_HOURS = 12;

export interface SessionUser { id: string; email: string; isAdmin: boolean; mfaEnabled: boolean; mfaVerified: boolean; sessionId: string }

export async function audit(db: pg.Pool, actor: string, action: string, subjectType?: string, subjectId?: string, data?: unknown, ip?: string) {
  await db.query('INSERT INTO audit_logs (actor, action, subject_type, subject_id, data, ip) VALUES ($1,$2,$3,$4,$5,$6)',
    [actor, action, subjectType ?? null, subjectId ?? null, data == null ? null : JSON.stringify(data), ip ?? null]);
}

function tokenFrom(req: Request): string | null {
  const h = req.headers.authorization;
  if (h?.startsWith('Bearer ')) return h.slice(7);
  return (req.cookies?.[SESSION_COOKIE] as string | undefined) ?? null;
}

export async function loadSession(db: pg.Pool, req: Request): Promise<SessionUser | null> {
  const t = tokenFrom(req);
  if (!t) return null;
  const r = await db.query(
    `SELECT s.id sid, s.mfa_verified, u.id, u.email, u.is_admin, u.mfa_enabled FROM sessions s JOIN users u ON u.id=s.user_id
      WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at > now() AND u.deleted_at IS NULL`, [sha256(t)]);
  const row = r.rows[0];
  if (!row) return null;
  return { id: row.id, email: row.email, isAdmin: row.is_admin, mfaEnabled: row.mfa_enabled, mfaVerified: row.mfa_verified, sessionId: row.sid };
}

/** Admin endpoints need an admin session that has passed TOTP (S27: MFA for administrators). */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(@InjectPool() private db: pg.Pool) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<Request & { user?: SessionUser }>();
    const u = await loadSession(this.db, req);
    if (!u) throw new UnauthorizedException();
    if (!u.isAdmin) throw new ForbiddenException();
    if (!u.mfaEnabled || !u.mfaVerified) throw new ForbiddenException('MFA required');
    req.user = u;
    return true;
  }
}

const Login = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(512) });
const Code = z.object({ code: z.string().regex(/^\d{6}$/) });

@Controller('auth')
export class AuthController {
  constructor(@InjectPool() private db: pg.Pool) {}

  @Post('login') @HttpCode(200) @Throttle({ default: { limit: AUTH_PER_MIN, ttl: 60_000 } })
  async login(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const p = Login.safeParse(body);
    if (!p.success) throw new BadRequestException('invalid input');
    const email = p.data.email.toLowerCase();
    const fails = Number((await this.db.query(`SELECT count(*) n FROM audit_logs WHERE action='login_failed' AND lower(subject_id)=$1 AND at > now() - interval '15 minutes'`, [email])).rows[0].n);
    if (fails >= LOGIN_LOCK_AFTER) {
      if (fails === LOGIN_LOCK_AFTER) await recordSecurityEvent(this.db, { kind: 'login_locked', ipHash: ipHash(req.ip), path: '/auth/login', ua: req.headers['user-agent'] ?? null, detail: { failures: fails } });
      await audit(this.db, 'anonymous', 'login_failed', 'user', email, { locked: true }, req.ip);
      throw new HttpException('Too many failed sign-ins for this account. Try again in 15 minutes.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const r = await this.db.query(`SELECT id, password_hash, mfa_enabled, is_admin FROM users WHERE lower(email)=$1 AND deleted_at IS NULL`, [email]);
    const u = r.rows[0];
    const ok = await verifyPassword(p.data.password, u?.password_hash ?? DUMMY_HASH);
    if (!u || !ok) {
      await audit(this.db, 'anonymous', 'login_failed', 'user', email, undefined, req.ip);
      throw new UnauthorizedException('invalid credentials');
    }
    const { token, hash } = newToken();
    await this.db.query(`INSERT INTO sessions (user_id, token_hash, ip, user_agent, expires_at) VALUES ($1,$2,$3,$4, now() + make_interval(hours => $5))`,
      [u.id, hash, req.ip ?? null, req.headers['user-agent'] ?? null, SESSION_HOURS]);
    await audit(this.db, u.id, 'login', 'user', u.id, undefined, req.ip);
    res.cookie(SESSION_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', maxAge: SESSION_HOURS * 3600_000, path: '/' });
    return { token, mfaRequired: u.mfa_enabled, mfaEnrolmentRequired: u.is_admin && !u.mfa_enabled };
  }

  /** First-time admin MFA enrolment: returns an otpauth URI for an authenticator app. */
  @Post('mfa/enrol') @HttpCode(200)
  async enrol(@Req() req: Request) {
    const u = await loadSession(this.db, req);
    if (!u) throw new UnauthorizedException();
    if (u.mfaEnabled) throw new BadRequestException('already enrolled');
    const secret = newTotpSecret();
    await this.db.query(`UPDATE users SET mfa_secret_enc=$2 WHERE id=$1`, [u.id, encrypt(secret)]);
    const issuer = encodeURIComponent(process.env.BRAND_NAME ?? 'BuySense Admin');
    return { otpauth: `otpauth://totp/${issuer}:${encodeURIComponent(u.email)}?secret=${secret}&issuer=${issuer}&digits=6&period=30`, secret };
  }

  @Post('mfa/verify') @HttpCode(200) @Throttle({ default: { limit: AUTH_PER_MIN, ttl: 60_000 } })
  async verify(@Body() body: unknown, @Req() req: Request) {
    const p = Code.safeParse(body);
    if (!p.success) throw new BadRequestException('invalid code');
    const u = await loadSession(this.db, req);
    if (!u) throw new UnauthorizedException();
    const mfaFails = Number((await this.db.query(`SELECT count(*) n FROM audit_logs WHERE action='mfa_failed' AND subject_id=$1 AND at > now() - interval '15 minutes'`, [u.id])).rows[0].n);
    if (mfaFails >= MFA_LOCK_AFTER) {
      await this.db.query(`UPDATE sessions SET revoked_at=now() WHERE id=$1`, [u.sessionId]);
      await recordSecurityEvent(this.db, { kind: 'mfa_locked', ipHash: ipHash(req.ip), path: '/auth/mfa/verify', ua: req.headers['user-agent'] ?? null, detail: { failures: mfaFails } });
      throw new HttpException('Too many wrong codes. Sign in again in 15 minutes.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const r = await this.db.query(`SELECT mfa_secret_enc FROM users WHERE id=$1`, [u.id]);
    const enc = r.rows[0]?.mfa_secret_enc;
    if (!enc || !verifyTotp(decrypt(enc), p.data.code)) {
      await audit(this.db, u.id, 'mfa_failed', 'user', u.id, undefined, req.ip);
      throw new UnauthorizedException('invalid code');
    }
    await this.db.query(`UPDATE users SET mfa_enabled=true WHERE id=$1`, [u.id]);
    await this.db.query(`UPDATE sessions SET mfa_verified=true WHERE id=$1`, [u.sessionId]);
    await audit(this.db, u.id, 'mfa_verified', 'user', u.id, undefined, req.ip);
    return { ok: true };
  }

  @Post('logout') @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const u = await loadSession(this.db, req);
    if (u) await this.db.query(`UPDATE sessions SET revoked_at=now() WHERE id=$1`, [u.sessionId]);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  }

  @Get('me')
  async me(@Req() req: Request) {
    const u = await loadSession(this.db, req);
    if (!u) throw new UnauthorizedException();
    return { email: u.email, isAdmin: u.isAdmin, mfaEnabled: u.mfaEnabled, mfaVerified: u.mfaVerified };
  }
}
