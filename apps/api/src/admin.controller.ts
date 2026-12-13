import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards, BadRequestException, NotFoundException, HttpCode } from '@nestjs/common';
import type { Request } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { CronExpressionParser } from 'cron-parser';
import { financeSummary, catalogueCounts, trafficSummary, agentSummary, ownerActionSummary } from '@gacp/db';
import { InjectPool } from './db.js';
import { AdminGuard, audit, type SessionUser } from './auth.js';
import { paypalConfig, sandboxSelfTest } from './paypal.js';

type AReq = Request & { user: SessionUser };
const AgentCode = z.string().regex(/^A\d{2}$/);

/**
 * Admin control centre API (S21). Every number comes from the database;
 * every control changes real state that the worker reads.
 */
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(@InjectPool() private db: pg.Pool) {}

  @Get('overview')
  async overview() {
    const now = new Date();
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [catalogue, today, month, trafficToday, trafficMonth, agents, ownerActions] = await Promise.all([
      catalogueCounts(this.db), financeSummary(this.db, { from: dayStart, to: now }), financeSummary(this.db, { from: monthStart, to: now }),
      trafficSummary(this.db, { from: dayStart, to: now }), trafficSummary(this.db, { from: monthStart, to: now }),
      agentSummary(this.db, { from: dayStart, to: now }), ownerActionSummary(this.db),
    ]);
    const x = (await this.db.query(`SELECT
        (SELECT count(*) FROM affiliate_programmes WHERE status IN ('approved','integrated')) networks_registered,
        (SELECT count(*) FROM programme_applications WHERE status IN ('submitted','pending','awaiting_owner')) pending_approvals,
        (SELECT count(DISTINCT merchant_id) FROM offers WHERE status='active' AND NOT is_synthetic) active_merchants,
        (SELECT value FROM system_settings WHERE key='emergency_pause') emergency_pause`)).rows[0];
    const topCountries = (await this.db.query(`SELECT o.country_code, count(*) clicks FROM affiliate_clicks k JOIN offers o ON o.id=k.offer_id WHERE k.clicked_at >= $1 GROUP BY 1 ORDER BY 2 DESC LIMIT 5`, [monthStart])).rows;
    const topProducts = (await this.db.query(`SELECT p.title, count(*) clicks FROM affiliate_clicks k JOIN offers o ON o.id=k.offer_id JOIN products p ON p.id=o.product_id WHERE k.clicked_at >= $1 GROUP BY 1 ORDER BY 2 DESC LIMIT 5`, [monthStart])).rows;
    return {
      generatedAt: now.toISOString(), emergencyPause: x.emergency_pause === true,
      catalogue, finance: { today, monthToDate: month },
      traffic: { today: trafficToday, monthToDate: trafficMonth },
      partners: { networksRegistered: Number(x.networks_registered), pendingApprovals: Number(x.pending_approvals), activeMerchants: Number(x.active_merchants) },
      agents, ownerActions: { outstanding: ownerActions.outstanding },
      topCountries, topProducts,
    };
  }

  // ─── Agents (S21: run now, pause, resume, logs, schedule, permissions, budget, retry) ───
  @Get('agents')
  async agents() {
    return (await this.db.query(`
      SELECT d.code, d.slug, d.name, d.department, d.purpose, d.schedule, d.timezone, d.state, d.enabled, d.paused,
             d.unmet_requirements, d.permissions, d.tools, d.uses_llm, d.financial, d.daily_cost_limit_usd::float,
             d.last_run_at, d.last_success_at, d.next_run_at,
             (SELECT coalesce(sum(cost_usd),0)::float FROM agent_costs c WHERE c.agent_code=d.code AND c.incurred_at >= date_trunc('day', now())) cost_today_usd,
             (SELECT count(*)::int FROM agent_runs r WHERE r.agent_code=d.code AND r.status='succeeded' AND r.started_at > now() - interval '7 days') ok_7d,
             (SELECT count(*)::int FROM agent_runs r WHERE r.agent_code=d.code AND r.status='failed' AND r.started_at > now() - interval '7 days') failed_7d
        FROM agent_definitions d ORDER BY d.code`)).rows;
  }

  private async agentOr404(code: string) {
    if (!AgentCode.safeParse(code).success) throw new BadRequestException('bad agent code');
    const r = await this.db.query(`SELECT code, permissions FROM agent_definitions WHERE code=$1`, [code]);
    if (!r.rowCount) throw new NotFoundException();
    return r.rows[0];
  }

  @Post('agents/:code/run') @HttpCode(202)
  async runNow(@Param('code') code: string, @Req() req: AReq) {
    await this.agentOr404(code);
    await this.db.query(`INSERT INTO agent_tasks (agent_code, created_by, kind) VALUES ($1,$2,'run_now')`, [code, req.user.id]);
    await audit(this.db, req.user.id, 'agent_run_now', 'agent', code, undefined, req.ip);
    return { queued: true, note: 'The worker picks this up within its control interval (default 30 s).' };
  }

  @Post('agents/:code/pause') @HttpCode(200)
  async pause(@Param('code') code: string, @Req() req: AReq) {
    await this.agentOr404(code);
    await this.db.query(`UPDATE agent_definitions SET paused=true, state='paused', updated_at=now() WHERE code=$1`, [code]);
    await audit(this.db, req.user.id, 'agent_pause', 'agent', code, undefined, req.ip);
    return { ok: true };
  }

  @Post('agents/:code/resume') @HttpCode(200)
  async resume(@Param('code') code: string, @Req() req: AReq) {
    await this.agentOr404(code);
    await this.db.query(`UPDATE agent_definitions SET paused=false, state='idle', updated_at=now() WHERE code=$1`, [code]);
    await audit(this.db, req.user.id, 'agent_resume', 'agent', code, undefined, req.ip);
    return { ok: true, note: 'State is recomputed by the worker on its next control cycle.' };
  }

  @Patch('agents/:code')
  async update(@Param('code') code: string, @Body() body: unknown, @Req() req: AReq) {
    const current = await this.agentOr404(code);
    const p = z.object({
      schedule: z.string().max(100).optional(),
      timezone: z.string().max(64).optional(),
      dailyCostLimitUsd: z.number().min(0).max(1000).optional(),
      enabled: z.boolean().optional(),
      permissions: z.array(z.string().max(64)).max(30).optional(),
    }).strict().safeParse(body);
    if (!p.success) throw new BadRequestException(p.error.issues.map((i) => i.message).join('; '));
    const d = p.data;
    if (d.schedule && d.schedule !== 'event') {
      try { CronExpressionParser.parse(d.schedule, { tz: d.timezone ?? 'UTC' }); } catch { throw new BadRequestException('invalid cron expression'); }
    }
    // Permissions can only be narrowed from the dashboard, never widened beyond the code-defined set (least privilege).
    if (d.permissions && !d.permissions.every((x) => (current.permissions as string[]).includes(x)))
      throw new BadRequestException('permissions can only be reduced from the dashboard');
    await this.db.query(`UPDATE agent_definitions SET
        schedule=coalesce($2, schedule), timezone=coalesce($3, timezone), daily_cost_limit_usd=coalesce($4, daily_cost_limit_usd),
        enabled=coalesce($5, enabled), permissions=coalesce($6, permissions), updated_at=now() WHERE code=$1`,
      [code, d.schedule ?? null, d.timezone ?? null, d.dailyCostLimitUsd ?? null, d.enabled ?? null, d.permissions ?? null]);
    await audit(this.db, req.user.id, 'agent_update', 'agent', code, d, req.ip);
    return { ok: true };
  }

  @Get('agents/:code/logs')
  async logs(@Param('code') code: string, @Query('limit') limit = '100') {
    await this.agentOr404(code);
    const n = Math.min(500, Math.max(1, Number(limit) || 100));
    const runs = (await this.db.query(`SELECT id, trigger, status, attempt, started_at, finished_at, summary, error, cost_usd FROM agent_runs WHERE agent_code=$1 ORDER BY started_at DESC LIMIT $2`, [code, n])).rows;
    const logs = (await this.db.query(`SELECT level, message, data, logged_at FROM agent_logs WHERE agent_code=$1 ORDER BY logged_at DESC LIMIT $2`, [code, n])).rows;
    return { runs, logs };
  }

  @Get('runs/failed')
  async failed() {
    return (await this.db.query(`SELECT r.id, r.agent_code, d.name, r.trigger, r.attempt, r.started_at, r.error FROM agent_runs r JOIN agent_definitions d ON d.code=r.agent_code WHERE r.status='failed' ORDER BY r.started_at DESC LIMIT 200`)).rows;
  }

  @Post('runs/:id/retry') @HttpCode(202)
  async retry(@Param('id') id: string, @Req() req: AReq) {
    if (!z.string().uuid().safeParse(id).success) throw new BadRequestException();
    const r = await this.db.query(`SELECT agent_code FROM agent_runs WHERE id=$1 AND status='failed'`, [id]);
    if (!r.rowCount) throw new NotFoundException('failed run not found');
    // Dedupe key makes a double-click retry idempotent.
    await this.db.query(`INSERT INTO agent_tasks (agent_code, created_by, kind, payload, dedupe_key) VALUES ($1,$2,'run_now',$3,$4) ON CONFLICT (dedupe_key) DO NOTHING`,
      [r.rows[0].agent_code, req.user.id, JSON.stringify({ retryOf: id }), `retry:${id}`]);
    await audit(this.db, req.user.id, 'run_retry', 'agent_run', id, undefined, req.ip);
    return { queued: true };
  }

  @Post('emergency-pause') @HttpCode(200)
  async emergency(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ paused: z.boolean() }).safeParse(body);
    if (!p.success) throw new BadRequestException();
    await this.db.query(`INSERT INTO system_settings (key, value, updated_by) VALUES ('emergency_pause', $1, $2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now(), updated_by=EXCLUDED.updated_by`, [JSON.stringify(p.data.paused), req.user.id]);
    await audit(this.db, req.user.id, p.data.paused ? 'emergency_pause_on' : 'emergency_pause_off', 'system', 'emergency_pause', undefined, req.ip);
    return { paused: p.data.paused };
  }

  // ─── Owner action centre (S22) ───
  @Get('owner-actions')
  async ownerActions(@Query('status') status = 'open') {
    const st = ['open', 'in_progress', 'done', 'dismissed', 'all'].includes(status) ? status : 'open';
    return (await this.db.query(`SELECT * FROM owner_actions WHERE ($1='all' OR status=$1) ORDER BY CASE urgency WHEN 'critical' THEN 0 WHEN 'urgent' THEN 1 ELSE 2 END, created_at DESC LIMIT 500`, [st])).rows;
  }

  @Patch('owner-actions/:id')
  async updateOwnerAction(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    if (!z.string().uuid().safeParse(id).success) throw new BadRequestException();
    const p = z.object({ status: z.enum(['open', 'in_progress', 'done', 'dismissed']) }).safeParse(body);
    if (!p.success) throw new BadRequestException();
    const r = await this.db.query(`UPDATE owner_actions SET status=$2, resolved_at=CASE WHEN $2 IN ('done','dismissed') THEN now() END WHERE id=$1 RETURNING continuation`, [id, p.data.status]);
    if (!r.rowCount) throw new NotFoundException();
    // Automatic continuation (S22.2): resume the waiting agent once the owner marks the action done.
    const cont = r.rows[0].continuation as { agent?: string; task?: string; payload?: unknown };
    if (p.data.status === 'done' && cont?.agent && AgentCode.safeParse(cont.agent).success)
      await this.db.query(`INSERT INTO agent_tasks (agent_code, created_by, kind, payload, dedupe_key) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (dedupe_key) DO NOTHING`,
        [cont.agent, req.user.id, cont.task ?? 'run_now', JSON.stringify(cont.payload ?? {}), `owner-action-continue:${id}`]);
    await audit(this.db, req.user.id, 'owner_action_update', 'owner_action', id, p.data, req.ip);
    return { ok: true, continued: p.data.status === 'done' && !!cont?.agent };
  }

  // ─── Reports, settings, partners ───
  @Get('reports/daily')
  async reports(@Query('limit') limit = '30') {
    return (await this.db.query(`SELECT period_start, generated_at, report FROM financial_reports WHERE period='daily' ORDER BY period_start DESC LIMIT $1`, [Math.min(365, Number(limit) || 30)])).rows;
  }

  @Get('partners/programmes')
  async programmes() {
    return (await this.db.query(`SELECT * FROM affiliate_programmes ORDER BY status, name`)).rows;
  }

  @Get('partners/suppliers')
  async suppliers() {
    return (await this.db.query(`SELECT * FROM suppliers ORDER BY status, name`)).rows;
  }

  @Get('settings')
  async settings() {
    const s = (await this.db.query(`SELECT key, value, updated_at FROM system_settings ORDER BY key`)).rows;
    const budgets = (await this.db.query(`SELECT key, amount::float, currency_code FROM budgets ORDER BY key`)).rows;
    const targets = (await this.db.query(`SELECT key, value::float, unit, note FROM business_targets ORDER BY key`)).rows;
    const integrations = (await this.db.query(`SELECT integration, secret_ref, status, verified_at FROM integration_credentials ORDER BY integration`)).rows;
    return { settings: s, budgets, targets, integrations };
  }

  @Patch('budgets/:key')
  async budget(@Param('key') key: string, @Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ amount: z.number().min(0).max(10_000_000) }).safeParse(body);
    if (!p.success) throw new BadRequestException();
    const r = await this.db.query(`UPDATE budgets SET amount=$2, updated_at=now(), updated_by=$3 WHERE key=$1`, [key, p.data.amount, req.user.id]);
    if (!r.rowCount) throw new NotFoundException();
    await audit(this.db, req.user.id, 'budget_update', 'budget', key, p.data, req.ip);
    return { ok: true };
  }

  /** S7.6 items only the owner can confirm before direct sales can open. */
  @Patch('settings/direct_sale_readiness')
  async readiness(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({
      supplierOrderingVerified: z.boolean(), returnResponsibilityEstablished: z.boolean(),
      taxRequirementsAddressed: z.boolean(), fundingLimitsConfigured: z.boolean(),
      maxOrderValueUsd: z.number().min(0).max(100_000),
    }).safeParse(body);
    if (!p.success) throw new BadRequestException();
    await this.db.query(`INSERT INTO system_settings (key, value, updated_at, updated_by) VALUES ('direct_sale_readiness',$1,now(),$2)
      ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now(), updated_by=$2`, [JSON.stringify(p.data), req.user.id]);
    await audit(this.db, req.user.id, 'direct_sale_readiness_update', 'setting', 'direct_sale_readiness', p.data, req.ip);
    return { ok: true };
  }

  /** AC23: checks the PayPal sandbox credentials and webhook from the live server. Sandbox only. */
  @Post('payments/paypal/selftest')
  @HttpCode(200)
  async paypalSelfTest(@Req() req: AReq) {
    const env = process.env;
    if (env.PAYPAL_ENV === 'live') throw new BadRequestException('self-test runs only with PAYPAL_ENV=sandbox');
    if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET) return { ok: false, steps: [{ step: 'credentials', ok: false, detail: 'PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET not set' }] };
    const result = await sandboxSelfTest(paypalConfig(env, false), env.SITE_URL ?? 'https://buysense.online');
    await this.db.query(`INSERT INTO integration_credentials (integration, secret_ref, status, verified_at, notes) VALUES ('paypal','env:PAYPAL_*',$1,CASE WHEN $2 THEN now() END,'sandbox self-test')
      ON CONFLICT (integration) DO UPDATE SET status=EXCLUDED.status, notes=EXCLUDED.notes, verified_at=COALESCE(EXCLUDED.verified_at, integration_credentials.verified_at)`, [result.ok ? 'verified' : 'failed', result.ok]);
    await audit(this.db, req.user.id, 'paypal_selftest', 'integration', 'paypal', result, req.ip);
    return result;
  }

  // ─── Product feeds (S8, AC3) ───
  @Get('feeds')
  async feeds() {
    return (await this.db.query(`SELECT f.id, f.name, f.merchant_name, f.model, f.format, f.url, f.country_code, f.default_currency, f.enabled, f.links_are_tracked,
        f.usage_authorisation, f.image_usage_rights, f.max_rows_per_run, f.resume_offset, f.last_run_at, f.last_status, f.default_commission_rate::float,
        b.rows_seen, b.rows_created, b.rows_updated, b.rows_rejected, b.status AS batch_status
      FROM product_feeds f LEFT JOIN import_batches b ON b.id=f.last_batch_id ORDER BY f.created_at`)).rows;
  }

  @Post('feeds')
  async addFeed(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({
      name: z.string().min(2).max(120), merchantName: z.string().min(2).max(120),
      model: z.enum(['affiliate', 'dropship', 'digital', 'software_affiliate', 'print_on_demand', 'lead_gen']),
      format: z.enum(['csv', 'xml', 'json']), url: z.string().url().max(2000).refine((u) => u.startsWith('https://'), 'https only'),
      authHeaderEnv: z.string().regex(/^FEED_[A-Z0-9_]{2,60}$/, 'must be an env var name starting with FEED_').optional(),
      jsonPath: z.string().max(200).optional(), fieldMapping: z.record(z.string(), z.array(z.string().max(100)).max(10)).optional(),
      country: z.string().regex(/^[A-Z]{2}$/), currency: z.string().regex(/^[A-Z]{3}$/), linksAreTracked: z.boolean().default(false),
      usageAuthorisation: z.string().min(10).max(1000), imageUsageRights: z.string().min(5).max(500).optional(),
      maxRowsPerRun: z.number().int().min(1).max(100000).default(2000), defaultCommissionRate: z.number().min(0).max(0.99).optional(),
    }).safeParse(body);
    if (!p.success) throw new BadRequestException(p.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    const host = new URL(p.data.url).hostname;
    if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.)/.test(host) || host.endsWith('.internal')) throw new BadRequestException('private addresses are not allowed');
    const d = p.data;
    const id = (await this.db.query(`INSERT INTO product_feeds (name, merchant_name, model, format, url, auth_header_env, json_path, field_mapping, country_code, default_currency,
        links_are_tracked, usage_authorisation, image_usage_rights, max_rows_per_run, default_commission_rate)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
      [d.name, d.merchantName, d.model, d.format, d.url, d.authHeaderEnv ?? null, d.jsonPath ?? null, JSON.stringify(d.fieldMapping ?? {}), d.country, d.currency,
       d.linksAreTracked, d.usageAuthorisation, d.imageUsageRights ?? null, d.maxRowsPerRun, d.defaultCommissionRate ?? null])).rows[0].id;
    // Registering an authorised feed satisfies Product Discovery's dependency (S29.4)
    await this.db.query(`INSERT INTO system_settings (key, value) VALUES ('satisfied_requirements', '["at least one authorised product feed configured"]'::jsonb)
      ON CONFLICT (key) DO UPDATE SET value = CASE WHEN system_settings.value ? 'at least one authorised product feed configured' THEN system_settings.value
        ELSE system_settings.value || '["at least one authorised product feed configured"]'::jsonb END`);
    await audit(this.db, req.user.id, 'feed_create', 'feed', id, { ...d, url: d.url.split('?')[0] }, req.ip);
    return { id };
  }

  @Patch('feeds/:id')
  async feedToggle(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ enabled: z.boolean() }).safeParse(body);
    if (!p.success || !z.string().uuid().safeParse(id).success) throw new BadRequestException();
    const r = await this.db.query(`UPDATE product_feeds SET enabled=$2 WHERE id=$1`, [id, p.data.enabled]);
    if (!r.rowCount) throw new NotFoundException();
    await audit(this.db, req.user.id, 'feed_toggle', 'feed', id, p.data, req.ip);
    return { ok: true };
  }

  @Patch('targets/:key')
  async target(@Param('key') key: string, @Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ value: z.number().min(0).max(100_000_000) }).safeParse(body);
    if (!p.success) throw new BadRequestException();
    if (key === 'publish_threshold' && p.data.value > 100) throw new BadRequestException('threshold is 0–100');
    const r = await this.db.query(`UPDATE business_targets SET value=$2 WHERE key=$1`, [key, p.data.value]);
    if (!r.rowCount) throw new NotFoundException();
    await audit(this.db, req.user.id, 'target_update', 'target', key, p.data, req.ip);
    return { ok: true };
  }

  @Get('countries')
  async countries() {
    return (await this.db.query(`SELECT code, name, currency_code, affiliate_enabled, direct_sales_enabled FROM countries ORDER BY name`)).rows;
  }

  /** S14.5: direct sales are opened per country by the owner. */
  @Patch('countries/:code')
  async country(@Param('code') code: string, @Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ directSalesEnabled: z.boolean() }).safeParse(body);
    if (!p.success || !/^[A-Z]{2}$/.test(code)) throw new BadRequestException();
    const r = await this.db.query(`UPDATE countries SET direct_sales_enabled=$2 WHERE code=$1`, [code, p.data.directSalesEnabled]);
    if (!r.rowCount) throw new NotFoundException();
    await audit(this.db, req.user.id, 'country_direct_sales', 'country', code, p.data, req.ip);
    return { ok: true };
  }

  @Get('categories')
  async categories() {
    return (await this.db.query(`SELECT c.id, c.parent_id, c.slug, c.name, c.status, c.target_count,
      (SELECT count(*)::int FROM products p WHERE p.category_id=c.id AND p.status='active' AND NOT p.is_synthetic) active_products
      FROM categories c ORDER BY c.parent_id NULLS FIRST, c.sort_order`)).rows;
  }

  @Get('audit')
  async auditLog() {
    return (await this.db.query(`SELECT actor, action, subject_type, subject_id, data, at FROM audit_logs ORDER BY at DESC LIMIT 300`)).rows;
  }
}
