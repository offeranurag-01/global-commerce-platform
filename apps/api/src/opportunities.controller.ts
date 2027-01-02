import { BadRequestException, Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Query, Req, Res, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { OPPORTUNITY_CONSENT, opportunityDate, sendMail, smtpConfig } from '@gacp/db';
import { InjectPool } from './db.js';
import { AdminGuard, audit, type SessionUser } from './auth.js';
import { FORM_LIMIT, mailCeilingReached, page } from './public.controller.js';

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;

/** Daily purchasing opportunity newsletter: own list, double opt-in, one-click stop (owner, 29 Dec 2026). */
@Controller('opportunities')
export class OpportunitiesController {
  constructor(@InjectPool() private db: pg.Pool) {}

  @Post('signup') @HttpCode(200) @Throttle(FORM_LIMIT)
  async signup(@Body() body: unknown, @Req() req: Request) {
    const p = z.object({ email: z.string().email().max(254), consent: z.literal(true), source: z.string().max(60).regex(/^[A-Za-z0-9_-]*$/).default('') }).safeParse(body);
    if (!p.success) throw new BadRequestException('Please enter a valid email address and tick the box.');
    if (!smtpConfig(process.env)) throw new ServiceUnavailableException('Email sign-up is not available yet.');
    const recent = Number((await this.db.query(`SELECT count(*) n FROM opportunity_signups WHERE email=$1 AND created_at > now() - interval '1 hour'`, [p.data.email])).rows[0].n);
    if (recent >= 2) return { status: 'confirmation_sent' };
    if (await mailCeilingReached(this.db)) throw new ServiceUnavailableException('Sign-ups are busy right now. Please try again in an hour.');
    const token = randomBytes(24).toString('base64url');
    await this.db.query(`INSERT INTO opportunity_signups (token, email, ip, source) VALUES ($1,$2,$3,$4)`, [token, p.data.email, req.ip ?? null, p.data.source]);
    const brand = process.env.BRAND_NAME ?? 'BuySense'; const site = (process.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '');
    const sent = await sendMail(this.db, process.env, { kind: 'newsletter_confirm', to: p.data.email, subject: 'Confirm your purchasing opportunity newsletter',
      text: `Someone (hopefully you) asked to get the ${brand} purchasing opportunity newsletter at this address: open buying needs from several countries and trades, at most one email a day.\n\nConfirm: ${site}/api/opportunities/confirm?token=${token}\n\nIf this was not you, ignore this email and nothing will be sent. Every email has a one-click stop link.\n\nTeam ${brand}` });
    return { status: sent.status === 'sent' ? 'confirmation_sent' : 'confirmation_not_sent' };
  }

  @Get('confirm')
  async confirm(@Query('token') token: string, @Res() res: Response) {
    const valid = typeof token === 'string' && TOKEN.test(token);
    // A link counts once: opening an old confirmation again never restarts emails that the reader has stopped.
    const fresh = valid ? (await this.db.query(`UPDATE opportunity_signups SET confirmed_at=now() WHERE token=$1 AND confirmed_at IS NULL AND created_at > now() - interval '7 days' RETURNING email, ip, source`, [token])).rows[0] : null;
    if (fresh) await this.db.query(`INSERT INTO opportunity_subscribers (email, status, consent_text, source, ip, stop_token) VALUES ($1,'opted_in',$2,$3,$4,$5)
        ON CONFLICT (email) DO UPDATE SET status='opted_in', consent_text=EXCLUDED.consent_text, source=EXCLUDED.source, ip=EXCLUDED.ip, changed_at=now()`,
      [fresh.email, OPPORTUNITY_CONSENT, fresh.source, fresh.ip, randomBytes(24).toString('base64url')]);
    const active = fresh || (valid && (await this.db.query(`SELECT 1 FROM opportunity_signups g JOIN opportunity_subscribers s ON s.email=g.email WHERE g.token=$1 AND s.status='opted_in'`, [token])).rowCount);
    this.html(res, active ? 200 : 404, active ? 'You are signed up' : 'Link not valid', active ? 'You will get the purchasing opportunity newsletter, at most one email a day. Every email has a one-click stop link.' : 'This confirmation link is not valid, has expired or was already used.');
  }

  @Get('stop')
  stopGet(@Query('token') token: string, @Res() res: Response) { return this.stop(token, res); }
  @Post('stop')
  stopPost(@Query('token') token: string, @Res() res: Response) { return this.stop(token, res); }
  private async stop(token: string, res: Response) {
    const ok = typeof token === 'string' && TOKEN.test(token)
      && ((await this.db.query(`UPDATE opportunity_subscribers SET status='opted_out', changed_at=now() WHERE stop_token=$1`, [token])).rowCount ?? 0) > 0;
    this.html(res, ok ? 200 : 404, ok ? 'Stopped' : 'Link not valid', ok ? 'You will not get the purchasing opportunity newsletter any more.' : 'This link is not valid.');
  }

  private html(res: Response, status: number, title: string, msg: string) {
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex');
    res.status(status).type('html').send(page(title, msg));
  }
}

/** Admin side: counts, and saving the day's issue after its lines were read again at their sources. A36 sends it hourly. */
@Controller('admin/opportunities')
@UseGuards(AdminGuard)
export class OpportunitiesAdminController {
  constructor(@InjectPool() private db: pg.Pool) {}

  @Get()
  async overview() {
    const one = async (sql: string) => Number((await this.db.query(sql)).rows[0].n);
    return {
      signups: await one(`SELECT count(DISTINCT email) n FROM opportunity_signups`),
      confirmed: await one(`SELECT count(*) n FROM opportunity_subscribers WHERE status='opted_in'`),
      stopped: await one(`SELECT count(*) n FROM opportunity_subscribers WHERE status='opted_out'`),
      bySource: (await this.db.query(`SELECT source, count(*)::int n FROM opportunity_subscribers WHERE status='opted_in' GROUP BY 1 ORDER BY 2 DESC`)).rows,
      issues: (await this.db.query(`SELECT i.issue_date::text date, i.subject, i.withdrawn_at, count(r.email) FILTER (WHERE r.status='sent')::int sent, count(r.email) FILTER (WHERE r.status='failed')::int failed
        FROM opportunity_issues i LEFT JOIN opportunity_recipients r USING (issue_date) GROUP BY i.issue_date ORDER BY i.issue_date DESC LIMIT 30`)).rows,
    };
  }

  /** Only today's issue can be saved, once: a stale issue can't go out and a sent text can't be changed. */
  @Post('issues') @HttpCode(200)
  async save(@Body() body: unknown, @Req() req: Request & { user: SessionUser }) {
    const p = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), subject: z.string().trim().min(5).max(150), text: z.string().trim().min(50).max(20_000) }).safeParse(body);
    if (!p.success) throw new BadRequestException('Give the date, a subject and the text of the issue.');
    if (p.data.date !== opportunityDate(new Date())) throw new BadRequestException("Only today's issue can be saved.");
    const r = await this.db.query(`INSERT INTO opportunity_issues (issue_date, subject, body, created_by) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [p.data.date, p.data.subject, p.data.text, req.user.email]);
    if (!r.rowCount) throw new BadRequestException("Today's issue is already saved. Withdraw it to stop it.");
    await audit(this.db, req.user.id, 'opportunity_issue_save', 'opportunity_issue', p.data.date, undefined, req.ip);
    return { ok: true };
  }

  @Post('issues/:date/withdraw') @HttpCode(200)
  async withdraw(@Param('date') date: string, @Req() req: Request & { user: SessionUser }) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException();
    const r = await this.db.query(`UPDATE opportunity_issues SET withdrawn_at=now() WHERE issue_date=$1::date AND withdrawn_at IS NULL`, [date]);
    if (!r.rowCount) throw new NotFoundException();
    await audit(this.db, req.user.id, 'opportunity_issue_withdraw', 'opportunity_issue', date, undefined, req.ip);
    return { ok: true };
  }
}
