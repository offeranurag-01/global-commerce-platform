/**
 * Search Console through the owner's own Google sign-in (17 Dec 2026): Search Console refused to add the service account
 * ("email not found"). The owner opens /api/admin/gsc/oauth/start while signed in to Admin, clicks Allow at Google once,
 * and A24/A28 use that access from then on. The refresh token is stored encrypted; nothing is shown or logged.
 */
import { Controller, Get, Query, Req, Res, UseGuards, BadRequestException } from '@nestjs/common';
import type { Request, Response } from 'express';
import type pg from 'pg';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { gscOauthUrl, gscOauthFinish } from '@gacp/db';
import { InjectPool } from './db.js';
import { AdminGuard, audit, type SessionUser } from './auth.js';

@Controller()
export class GscController {
  constructor(@InjectPool() private db: pg.Pool) {}

  @Get('admin/gsc/oauth/start')
  @UseGuards(AdminGuard)
  async start(@Req() req: Request & { user?: SessionUser }, @Res() res: Response) {
    const state = randomBytes(24).toString('base64url');
    const url = gscOauthUrl(process.env, state);
    if (!url) { res.status(409).json({ message: 'Set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in Hostinger first' }); return; }
    await this.db.query(`INSERT INTO system_settings (key, value) VALUES ('gsc_oauth_state', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`,
      [JSON.stringify({ state, at: Date.now(), by: req.user?.id })]);
    res.redirect(302, url);
  }

  @Get('gsc/oauth/callback')
  async callback(@Query('code') code: string | undefined, @Query('state') state: string | undefined, @Query('error') error: string | undefined, @Res() res: Response) {
    const row = (await this.db.query(`SELECT value FROM system_settings WHERE key='gsc_oauth_state'`)).rows[0]?.value as { state?: string; at?: number; by?: string } | undefined;
    const fresh = row?.state && row.at && Date.now() - row.at < 15 * 60_000;
    const same = fresh && state && state.length === row!.state!.length && timingSafeEqual(Buffer.from(state), Buffer.from(row!.state!));
    if (!same) throw new BadRequestException('This sign-in link has expired. Start again from Admin.');
    await this.db.query(`DELETE FROM system_settings WHERE key='gsc_oauth_state'`);
    if (error || !code) { res.redirect(302, '/admin?gsc=cancelled'); return; }
    try { await gscOauthFinish(this.db, process.env, code); } catch (e) { res.redirect(302, `/admin?gsc=failed&why=${encodeURIComponent(String((e as Error).message).slice(0, 120))}`); return; }
    if (row?.by) await audit(this.db, row.by, 'gsc_oauth_connected', 'integration', 'search_console', {}).catch(() => null);
    // A28 and A24 run on their next tick.
    await this.db.query(`UPDATE agent_definitions SET next_run_at = now() WHERE code IN ('A24','A28')`).catch(() => null);
    res.redirect(302, '/admin?gsc=connected');
  }
}
