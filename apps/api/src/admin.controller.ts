import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards, BadRequestException, NotFoundException, HttpCode } from '@nestjs/common';
import type { Request } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { CronExpressionParser } from 'cron-parser';
import { financeSummary, catalogueCounts, trafficSummary, agentSummary, ownerActionSummary, importCommissions, sendMail, smtpConfig, verifySmtp, checkMailDns,
  cuelinksConfig, cuelinksPing, cuelinksCampaigns, cuelinksConvert, cuelinksTransactionsSince, markCuelinksIntegrated, CUELINKS_LINK_HOSTS,
  awinConfig, awinJoinedProgrammes, syncAwinProgrammes, awinFeedList, syncAwinFeeds, awinRecentTransactions,
  admitadConfig, admitadToken, admitadWebsite, admitadGrantedScopes, admitadConnectedProgrammes, syncAdmitadProgrammes, admitadActions,
  SUPPLIERS, supplierItems, ensureSupplierFeed, type SupplierCode, shippingDryRun, withdrawWhatsappConsent, ownerOutboxStatus, ownerOutboxRows, withdrawOwnerOutbox, auditEvidence, agentEveningReport, campaignVisits } from '@gacp/db';
import { parseCommissionReport, flagsFromEnv, MODULE_FLAGS } from '@gacp/core';
import { InjectPool } from './db.js';
import { AdminGuard, audit, type SessionUser } from './auth.js';
import { paypalConfig, sandboxSelfTest } from './paypal.js';
import { decrypt } from './security.js';
import { orderLines, sendOrderShipped, setAdStatus } from '@gacp/db';

type AReq = Request & { user: SessionUser };
const AgentCode = z.string().regex(/^A\d{2}$/);
const Uuid = z.string().uuid();
const flags_paused = (env: Record<string, string | undefined>) => ['1', 'true', 'yes', 'on'].includes(String(env.FEEDS_PAUSED ?? '').trim().toLowerCase());
const LIVE_PROGRAMME = ['approved', 'integrated', 'provisional'];
const ProgrammeFields = z.object({
  name: z.string().min(2).max(120), kind: z.enum(['network', 'software', 'digital', 'travel', 'direct']),
  programmeUrl: z.string().url().max(500).refine((u) => u.startsWith('https://'), 'https only').optional(),
  status: z.enum(['research_candidate', 'verifying', 'eligible', 'ineligible', 'ready_to_apply', 'awaiting_owner', 'applied', 'pending', 'provisional', 'approved', 'rejected', 'integrated', 'suspended']),
  countries: z.array(z.string().regex(/^[A-Z]{2}$/)).max(250).optional(), commissionDesc: z.string().max(500).optional(),
  commissionRate: z.number().min(0).max(0.99).optional(), attributionWindowDays: z.number().int().min(0).max(365).optional(),
  payoutThreshold: z.number().min(0).max(1_000_000).optional(), payoutCurrency: z.string().regex(/^[A-Z]{3}$/).optional(),
});
const PROGRAMME_COLS: Record<string, string> = { name: 'name', kind: 'kind', programmeUrl: 'programme_url', status: 'status', countries: 'countries', commissionDesc: 'commission_desc',
  commissionRate: 'commission_rate', attributionWindowDays: 'attribution_window_days', payoutThreshold: 'payout_threshold', payoutCurrency: 'payout_currency' };
const MAX_REPORT_BYTES = 6 * 1024 * 1024;
const issues = (e: z.ZodError) => e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
async function readText(req: Request, max: number): Promise<string> {
  const chunks: Buffer[] = []; let n = 0;
  for await (const c of req as unknown as AsyncIterable<Buffer>) { n += c.length; if (n > max) throw new BadRequestException(`report larger than ${max / 1024 / 1024} MB`); chunks.push(c); }
  return Buffer.concat(chunks).toString('utf8');
}
async function satisfy(db: pg.Pool, note: string) {
  await db.query(`INSERT INTO system_settings (key, value) VALUES ('satisfied_requirements', jsonb_build_array($1::text))
    ON CONFLICT (key) DO UPDATE SET value = CASE WHEN system_settings.value ? $1 THEN system_settings.value ELSE system_settings.value || jsonb_build_array($1::text) END`, [note]);
}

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
        (SELECT value FROM system_settings WHERE key='emergency_pause') emergency_pause,
        (SELECT count(*) FROM affiliate_accounts) our_affiliates,
        (SELECT coalesce(json_object_agg(c, n), '{}') FROM (SELECT trim(currency_code) c, sum(commission)::float n FROM affiliate_sales WHERE status='due' AND commission > 0 GROUP BY 1) t) affiliates_due`)).rows[0];
    const topCountries = (await this.db.query(`SELECT o.country_code, count(*) clicks FROM affiliate_clicks k JOIN offers o ON o.id=k.offer_id WHERE k.clicked_at >= $1 GROUP BY 1 ORDER BY 2 DESC LIMIT 5`, [monthStart])).rows;
    const topProducts = (await this.db.query(`SELECT p.title, count(*) clicks FROM affiliate_clicks k JOIN offers o ON o.id=k.offer_id JOIN products p ON p.id=o.product_id WHERE k.clicked_at >= $1 GROUP BY 1 ORDER BY 2 DESC LIMIT 5`, [monthStart])).rows;
    return {
      generatedAt: now.toISOString(), emergencyPause: x.emergency_pause === true,
      catalogue, finance: { today, monthToDate: month },
      traffic: { today: trafficToday, monthToDate: trafficMonth },
      partners: { networksRegistered: Number(x.networks_registered), pendingApprovals: Number(x.pending_approvals), activeMerchants: Number(x.active_merchants) },
      affiliates: { joined: Number(x.our_affiliates), due: x.affiliates_due }, // people who joined our own programme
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
             (SELECT coalesce(sum(cost_usd),0)::float FROM agent_costs c WHERE c.agent_code=d.code AND c.incurred_at > now() - interval '7 days') cost_7d_usd,
             (SELECT count(*)::int FROM agent_costs c WHERE c.agent_code=d.code AND c.incurred_at > now() - interval '7 days') cost_rows_7d,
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
    (globalThis as { __gacpTickRequested?: boolean }).__gacpTickRequested = true; // start within one self-tick (23 Dec)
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

  @Post('partners/programmes')
  async addProgramme(@Body() body: unknown, @Req() req: AReq) {
    const p = ProgrammeFields.safeParse(body);
    if (!p.success) throw new BadRequestException(issues(p.error));
    const keys = Object.keys(p.data) as (keyof typeof p.data)[];
    const id = (await this.db.query(`INSERT INTO affiliate_programmes (${keys.map((k) => PROGRAMME_COLS[k]).join(',')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')})
      ON CONFLICT (name) DO NOTHING RETURNING id`, keys.map((k) => p.data[k]))).rows[0]?.id;
    if (!id) throw new BadRequestException('a programme with that name already exists');
    await audit(this.db, req.user.id, 'programme_create', 'programme', id, p.data, req.ip);
    return { id };
  }

  @Patch('partners/programmes/:id')
  async editProgramme(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    if (!Uuid.safeParse(id).success) throw new BadRequestException('bad id');
    const p = ProgrammeFields.partial().safeParse(body);
    if (!p.success) throw new BadRequestException(issues(p.error));
    const keys = Object.keys(p.data) as (keyof typeof p.data)[];
    if (!keys.length) throw new BadRequestException('nothing to change');
    const r = await this.db.query(`UPDATE affiliate_programmes SET ${keys.map((k, i) => `${PROGRAMME_COLS[k]}=$${i + 2}`).join(', ')}, updated_at=now() WHERE id=$1`, [id, ...keys.map((k) => p.data[k])]);
    if (!r.rowCount) throw new NotFoundException();
    await audit(this.db, req.user.id, 'programme_update', 'programme', id, p.data, req.ip);
    return { ok: true };
  }

  @Get('partners/programmes/:id/templates')
  async templates(@Param('id') id: string) {
    if (!Uuid.safeParse(id).success) throw new BadRequestException();
    return (await this.db.query(`SELECT id, country_code, template, append_params, allowed_hosts, publisher_id_ref, sub_id_param FROM affiliate_link_templates WHERE programme_id=$1 ORDER BY country_code NULLS FIRST`, [id])).rows;
  }

  /** Link templates (S6.8): publisher ids stay in env vars named AFF_*; only the name is stored. */
  @Post('partners/programmes/:id/templates')
  async addTemplate(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    if (!Uuid.safeParse(id).success) throw new BadRequestException('bad id');
    const p = z.object({
      country: z.string().regex(/^[A-Z]{2}$/).optional(),
      template: z.string().min(5).max(1000).refine((t) => t === '{url}' || (t.startsWith('https://') && /\{(encodedUrl|url)\}/.test(t)), 'must be {url} or an https link containing {encodedUrl} or {url}'),
      allowedHosts: z.array(z.string().regex(/^[a-z0-9.-]{3,253}$/)).min(1).max(200), // networks like Cuelinks cover many merchants
      appendParams: z.record(z.string().regex(/^[A-Za-z0-9_.-]{1,40}$/), z.string().max(200)).optional(),
      publisherIdRef: z.string().regex(/^AFF_[A-Z0-9_]{2,60}$/, 'must be an env var name starting with AFF_').optional(),
      subIdParam: z.string().regex(/^[A-Za-z0-9_]{1,40}$/).optional(),
    }).safeParse(body);
    if (!p.success) throw new BadRequestException(issues(p.error));
    const d = p.data;
    const r = await this.db.query(`INSERT INTO affiliate_link_templates (programme_id, country_code, template, append_params, allowed_hosts, publisher_id_ref, sub_id_param)
      SELECT $1,$2,$3,$4,$5,$6,$7 WHERE EXISTS (SELECT 1 FROM affiliate_programmes WHERE id=$1)
      ON CONFLICT (programme_id, country_code) DO UPDATE SET template=EXCLUDED.template, append_params=EXCLUDED.append_params, allowed_hosts=EXCLUDED.allowed_hosts,
        publisher_id_ref=EXCLUDED.publisher_id_ref, sub_id_param=EXCLUDED.sub_id_param RETURNING id`,
      [id, d.country ?? null, d.template, JSON.stringify(d.appendParams ?? {}), d.allowedHosts, d.publisherIdRef ?? null, d.subIdParam ?? null]);
    if (!r.rowCount) throw new NotFoundException();
    await audit(this.db, req.user.id, 'link_template_upsert', 'programme', id, d, req.ip);
    return { id: r.rows[0].id };
  }

  /** Commission report import (S23, A47). Body is the network's CSV export (Content-Type: text/csv). */
  @Post('partners/programmes/:id/commissions')
  async importReport(@Param('id') id: string, @Query('currency') currency: string | undefined, @Req() req: AReq) {
    if (!Uuid.safeParse(id).success) throw new BadRequestException();
    if (!String(req.headers['content-type'] ?? '').startsWith('text/csv')) throw new BadRequestException('send the report as text/csv');
    const prog = (await this.db.query(`SELECT status, payout_currency FROM affiliate_programmes WHERE id=$1`, [id])).rows[0];
    if (!prog) throw new NotFoundException();
    if (!LIVE_PROGRAMME.includes(prog.status)) throw new BadRequestException('commission reports can only be imported for approved, integrated or provisional programmes');
    const cur = currency && /^[A-Z]{3}$/.test(currency) ? currency : (prog.payout_currency ?? 'USD');
    const { rows, errors } = parseCommissionReport(await readText(req, MAX_REPORT_BYTES), cur);
    if (!rows.length) throw new BadRequestException(errors.slice(0, 5).join('; ') || 'no rows');
    const stats = await importCommissions(this.db, id, rows);
    await this.db.query(`UPDATE affiliate_programmes SET checks = checks || jsonb_build_object('last_report_import_at', now()::text), updated_at=now() WHERE id=$1`, [id]);
    await satisfy(this.db, 'commission report imported or network reporting API configured');
    await audit(this.db, req.user.id, 'commission_import', 'programme', id, { ...stats, rows: rows.length, errors: errors.length }, req.ip);
    return { ...stats, rows: rows.length, errors: errors.slice(0, 20), errorCount: errors.length };
  }

  // ─── Customer support inbox (S19, A41) ───
  @Get('support')
  async support(@Query('status') status = 'open') {
    if (!['open', 'answered', 'escalated', 'closed'].includes(status)) throw new BadRequestException();
    return (await this.db.query(`SELECT id, email, subject, body, status, category, reply_draft, created_at FROM customer_enquiries WHERE status=$1 ORDER BY created_at LIMIT 200`, [status])).rows;
  }

  @Patch('support/:id')
  async supportUpdate(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ status: z.enum(['open', 'answered', 'escalated', 'closed']) }).safeParse(body);
    if (!p.success || !Uuid.safeParse(id).success) throw new BadRequestException();
    const r = await this.db.query(`UPDATE customer_enquiries SET status=$2 WHERE id=$1`, [id, p.data.status]);
    if (!r.rowCount) throw new NotFoundException();
    await audit(this.db, req.user.id, 'enquiry_status', 'enquiry', id, p.data, req.ip);
    return { ok: true };
  }

  /** Reply to an enquiry from the business mailbox. A person writes or approves every reply (S19). */
  @Post('support/:id/reply')
  @HttpCode(200)
  async supportReply(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ text: z.string().min(10).max(10000) }).safeParse(body);
    if (!p.success || !Uuid.safeParse(id).success) throw new BadRequestException('write a reply of at least 10 characters');
    const e = (await this.db.query(`SELECT email, subject, body FROM customer_enquiries WHERE id=$1`, [id])).rows[0];
    if (!e) throw new NotFoundException();
    const c = smtpConfig(process.env);
    if (!c) throw new BadRequestException('email is not set up (SMTP_USER / SMTP_PASSWORD)');
    const quoted = e.body.split('\n').map((l: string) => `> ${l}`).join('\n');
    const r = await sendMail(this.db, process.env, { kind: 'support_reply', to: e.email, replyTo: c.user, relatedId: id,
      subject: `Re: ${e.subject || 'your message'}`, text: `${p.data.text}\n\n${process.env.BRAND_NAME ?? 'BuySense'} support\n\n${quoted}` });
    if (r.status !== 'sent') throw new BadRequestException(`not sent: ${r.error}`);
    await this.db.query(`UPDATE customer_enquiries SET status='answered' WHERE id=$1`, [id]);
    await audit(this.db, req.user.id, 'enquiry_reply', 'enquiry', id, { messageId: r.messageId }, req.ip);
    return { ok: true };
  }

  @Get('partners/suppliers')
  async suppliers() {
    return (await this.db.query(`SELECT * FROM suppliers ORDER BY status, name`)).rows;
  }

  /** Ops: what the database is doing right now (stuck locks, long queries). Admin only; read-only. */
  @Get('diagnostics/db')
  async dbDiagnostics() {
    const pool = this.db as pg.Pool & { totalCount?: number; idleCount?: number; waitingCount?: number };
    const activity = (await this.db.query(`SELECT pid, state, wait_event_type, wait_event, pg_blocking_pids(pid) blocked_by,
        round(extract(epoch FROM now() - coalesce(xact_start, query_start)))::int seconds, left(regexp_replace(query, '\s+', ' ', 'g'), 200) query
      FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid() ORDER BY seconds DESC NULLS LAST LIMIT 30`)).rows;
    const locks = (await this.db.query(`SELECT l.pid, l.mode, l.granted, c.relname, l.locktype, l.objid FROM pg_locks l LEFT JOIN pg_class c ON c.oid=l.relation
      WHERE l.database = (SELECT oid FROM pg_database WHERE datname=current_database()) OR l.locktype='advisory' ORDER BY l.granted, l.pid LIMIT 60`)).rows;
    return { pool: { total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount }, activity, locks };
  }

  /** Ops: how the website's server renders reach the API (base URL host, recent failures) and a live probe of one product page call. */
  @Get('diagnostics/ssr')
  async ssr(@Query('slug') slug?: string) {
    const base = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
    const failures = (globalThis as { __ssrApiFailures?: unknown[] }).__ssrApiFailures ?? [];
    let probe: unknown = null;
    if (slug && /^[a-z0-9-]{1,200}$/.test(slug)) {
      try {
        const r = await fetch(`${base}/catalog/products/${slug}`, { headers: process.env.INTERNAL_API_TOKEN ? { 'x-internal-render': process.env.INTERNAL_API_TOKEN } : {}, cache: 'no-store', signal: AbortSignal.timeout(10_000) });
        probe = { status: r.status, body: (await r.text()).slice(0, 200) };
      } catch (e) { probe = { error: String((e as Error).message).slice(0, 300) }; }
    }
    return { base: base.replace(/\/\/[^@/]*@/, '//'), internalTokenSet: !!process.env.INTERNAL_API_TOKEN, probe, recentFailures: failures.slice(0, 20) };
  }

  /** Ops: cancel one running query (pg_cancel_backend; never terminates sessions). */
  @Post('diagnostics/db/cancel/:pid')
  @HttpCode(200)
  async cancelQuery(@Param('pid') pid: string, @Req() req: AReq) {
    const n = Number(pid); if (!Number.isInteger(n) || n <= 0) throw new BadRequestException();
    const r = (await this.db.query(`SELECT pg_cancel_backend($1) ok`, [n])).rows[0];
    await audit(this.db, req.user.id, 'db_cancel_query', 'pid', String(n), r, req.ip);
    return r;
  }

  /** Click quality (owner, 15 Dec): how many clicks to shops look like real shoppers, and why the rest do not. */
  @Get('clicks/quality')
  async clickQuality() {
    const by = (await this.db.query(`SELECT
        CASE WHEN is_bot THEN 'bot or link checker' WHEN internal THEN 'our own admin session'
             WHEN referrer IS NULL THEN 'no referrer (crawler, app or copied link)'
             WHEN split_part(split_part(referrer, '://', 2), '/', 1) IN ('buysense.online', 'www.buysense.online') THEN 'from a BuySense page' ELSE 'other referrer' END reason,
        count(*)::int n, count(DISTINCT session_id)::int sessions, min(clicked_at) AS first_at, max(clicked_at) AS last_at
      FROM affiliate_clicks GROUP BY 1 ORDER BY 2 DESC`)).rows;
    const byHour = (await this.db.query(`SELECT date_trunc('hour', clicked_at) AS hour, count(*)::int n, count(*) FILTER (WHERE referrer IS NULL)::int no_ref
      FROM affiliate_clicks GROUP BY 1 ORDER BY 1`)).rows;
    const referrers = (await this.db.query(`SELECT split_part(coalesce(referrer,'(none)'), '?', 1) ref, count(*)::int n FROM affiliate_clicks GROUP BY 1 ORDER BY 2 DESC LIMIT 15`)).rows;
    const ua = (await this.db.query(`SELECT coalesce(ua_class,'(not recorded before 15 Dec)') ua, count(*)::int n FROM affiliate_clicks GROUP BY 1 ORDER BY 2 DESC`)).rows;
    return { byReason: by, byHour, referrers, userAgents: ua };
  }

  /**
   * Shop funnel (23 Dec): product views -> Buy now clicks -> checkout opens (and blocked by country) -> orders -> paid,
   * plus top product pages, visitors by country and searches with and without results. All cookie-free counts or
   * order rows; our own test orders (synthetic, or placed from a buysense.online address) are left out.
   */
  @Get('funnel')
  async funnel(@Query('days') daysQ?: string) {
    const days = Math.min(90, Math.max(1, Number.parseInt(daysQ ?? '30', 10) || 30));
    const q = async (sql: string) => (await this.db.query(sql, [days])).rows;
    const since = `current_date - ($1::int - 1)`;
    const [views] = await q(`SELECT coalesce(sum(views),0)::int product_views, coalesce(sum(views) FILTER (WHERE source <> 'internal'),0)::int product_views_external
      FROM page_views_daily WHERE path LIKE '/p/%' AND day >= ${since}`);
    const steps = await q(`SELECT step, coalesce(sum(n),0)::int n FROM funnel_daily WHERE day >= ${since} GROUP BY 1`);
    const blocked = await q(`SELECT country_code, sum(n)::int n FROM funnel_daily WHERE step='checkout_blocked' AND day >= ${since} GROUP BY 1 ORDER BY 2 DESC LIMIT 20`);
    const [checkoutPage] = await q(`SELECT coalesce(sum(views),0)::int n FROM page_views_daily WHERE path = '/checkout' AND day >= ${since}`);
    const real = `NOT o.is_synthetic AND coalesce(o.email,'') NOT ILIKE '%@buysense.online' AND o.created_at >= ${since}`;
    const [orders] = await q(`SELECT count(*)::int created, count(*) FILTER (WHERE o.paid_at IS NOT NULL)::int paid,
        count(*) FILTER (WHERE o.paid_at IS NULL AND o.status IN ('created','payment_pending'))::int unpaid FROM orders o WHERE ${real}`);
    const [testOrders] = await q(`SELECT count(*)::int n FROM orders o WHERE (o.is_synthetic OR coalesce(o.email,'') ILIKE '%@buysense.online') AND o.created_at >= ${since}`);
    const topProducts = await q(`SELECT substr(v.path, 4) slug, sum(v.views)::int views, p.title,
        best.model, best.price, best.currency_code currency, best.country_code offer_country,
        (SELECT json_object_agg(c, n) FROM (SELECT coalesce(nullif(x.country_code,''),'?') c, sum(x.views)::int n FROM page_views_daily x WHERE x.path = v.path AND x.day >= ${since} GROUP BY 1) t) countries
      FROM page_views_daily v LEFT JOIN products p ON p.slug = substr(v.path, 4)
      LEFT JOIN LATERAL (SELECT o.model, o.price::float price, o.currency_code, o.country_code FROM offers o WHERE o.product_id = p.id AND o.status = 'active' ORDER BY o.price LIMIT 1) best ON true
      WHERE v.path LIKE '/p/%' AND v.day >= ${since} GROUP BY v.path, p.id, p.title, best.model, best.price, best.currency_code, best.country_code ORDER BY 2 DESC LIMIT 15`);
    const countries = await q(`SELECT coalesce(nullif(country_code,''),'unknown') country, sum(views)::int visits FROM page_views_daily
      WHERE source <> 'internal' AND day >= ${since} GROUP BY 1 ORDER BY 2 DESC LIMIT 25`);
    const searches = await q(`SELECT lower(query) query, count(*)::int n, max(results)::int results FROM search_history WHERE searched_at >= ${since} GROUP BY 1 ORDER BY 2 DESC LIMIT 20`);
    const noResults = await q(`SELECT lower(query) query, count(*)::int n FROM search_history WHERE searched_at >= ${since} AND coalesce(results,0) = 0 GROUP BY 1 ORDER BY 2 DESC LIMIT 20`);
    const step = (k: string) => steps.find((x) => x.step === k)?.n ?? 0;
    return { days, productViews: views.product_views, productViewsFromOutside: views.product_views_external,
      buyNowClicks: step('buy_now_click'), checkoutOpens: step('checkout_open'), checkoutBlocked: step('checkout_blocked'), whatsappClicks: step('whatsapp_click'), checkoutBlockedByCountry: blocked,
      checkoutPageViews: checkoutPage.n, orders: { ...orders, ourOwnTestsLeftOut: testOrders.n }, topProducts, visitsByCountry: countries,
      topSearches: searches, zeroResultSearches: noResults,
      note: 'Buy now, checkout open and blocked counts start on 23 Dec 2026. Page views are cookie-free server counts with known bots removed.' };
  }

  /**
   * Shipping dry run (23 Dec): asks the suppliers' free shipping APIs what our top direct-sale products would cost to deliver
   * to countries where checkout is still closed, and works out price and margin with the same pricing rule as A15.
   * Creates, changes and publishes no offer; the only thing stored is this report (system_settings 'shipping_dry_run').
   */
  @Post('shipping-dry-run') @HttpCode(202)
  async startShippingDryRun(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ countries: z.array(z.enum(['SG', 'AU', 'CA', 'GB', 'AE', 'NZ', 'IN'])).min(1).max(5), limit: z.number().int().min(1).max(30).default(20) }).safeParse(body ?? {});
    if (!p.success) throw new BadRequestException();
    const cur = (await this.db.query(`SELECT value FROM system_settings WHERE key='shipping_dry_run'`)).rows[0]?.value;
    if (cur?.status === 'running' && Date.now() - Date.parse(cur.startedAt) < 30 * 60_000) return { started: false, note: 'a dry run is already running' };
    const save = (v: unknown) => this.db.query(`INSERT INTO system_settings (key, value, updated_at) VALUES ('shipping_dry_run', $1, now()) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`, [JSON.stringify(v)]);
    const startedAt = new Date().toISOString();
    await save({ status: 'running', startedAt, countries: p.data.countries, limit: p.data.limit });
    await audit(this.db, req.user.id, 'shipping_dry_run', 'system_settings', 'shipping_dry_run', p.data, req.ip);
    void shippingDryRun(this.db, process.env, p.data.countries, p.data.limit)
      .then((rows) => save({ status: 'done', startedAt, finishedAt: new Date().toISOString(), countries: p.data.countries, rows }))
      .catch((e) => save({ status: 'failed', startedAt, error: String((e as Error).message).slice(0, 300) }));
    return { started: true, note: 'Takes about 2 seconds per product and country (CJ allows 1 request a second). Read GET /admin/shipping-dry-run.' };
  }

  @Get('shipping-dry-run')
  async shippingDryRunResult() {
    return (await this.db.query(`SELECT value, updated_at FROM system_settings WHERE key='shipping_dry_run'`)).rows[0] ?? { value: null };
  }

  /** WhatsApp opt-ins (owner 23 Dec): counts only; message a number first only while its consent is live. */
  /** 23 Dec: owner outbox queue (sent from info@ by A36, 20 a run, replies and deals first). */
  @Get('owner-outbox')
  async ownerOutbox() { return ownerOutboxStatus(this.db); }

  /** 23 Dec (owner's email audit): the outbox emails themselves, last `hours` (default 48), with bounce / opt-out flags. Read only. */
  @Get('owner-outbox/rows')
  async ownerOutboxList(@Query('hours') hours?: string) { return { rows: await ownerOutboxRows(this.db, Number(hours ?? 48)) }; }

  /** 29 Dec 2026: withdraw queued outbox emails (by id) before they are sent. Sent or failed rows never change. Audited. */
  @Post('owner-outbox/withdraw') @HttpCode(200)
  async ownerOutboxWithdraw(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ ids: z.array(z.string().uuid()).min(1).max(50) }).safeParse(body);
    if (!p.success) throw new BadRequestException('ids must be 1-50 outbox ids');
    const withdrawn = await withdrawOwnerOutbox(this.db, p.data.ids);
    await audit(this.db, req.user.id, 'owner_outbox_withdraw', 'owner_outbox', withdrawn.map((w) => w.id).join(',').slice(0, 300) || 'none', { asked: p.data.ids.length, withdrawn: withdrawn.length }, req.ip);
    return { withdrawn: withdrawn.length, notQueued: p.data.ids.length - withdrawn.length };
  }

  /** Evening agent report (owner 24 Dec 2026): what each site agent did in the last 24 hours and its result, no-result agents first. Numbers only. */
  @Get('agents/evening-report')
  async agentsEveningReport() { return agentEveningReport(this.db); }

  /** Visits from tagged links by utm_campaign and source, last `days` (default 7). */
  @Get('campaign-visits')
  async campaignVisitCounts(@Query('days') days?: string) { return campaignVisits(this.db, Number(days)); }

  /**
   * Own product pages (24 Dec 2026): visits per /our-products/<slug> page (cookie-free daily counts) and the business requests
   * sent from each page's form. A request is credited to a page by its link tag (utm_source 'our-products') or, when the visitor
   * came from a tagged post, by the page line the form writes into the request details. Our own test requests are left out.
   */
  @Get('own-product-pages')
  async ownProductPages(@Query('days') days?: string) {
    const d = Math.min(Math.max(Number(days) || 30, 1), 90);
    const views = (await this.db.query(`SELECT substring(path from '^/our-products/([a-z0-9-]+)$') slug, sum(views)::int views,
        sum(views) FILTER (WHERE source NOT IN ('direct','internal',''))::int from_outside
      FROM page_views_daily WHERE day > current_date - $1::int AND path ~ '^/our-products/[a-z0-9-]+$' GROUP BY 1 ORDER BY 2 DESC`, [d])).rows;
    const requests = (await this.db.query(`SELECT COALESCE(CASE WHEN utm_source='our-products' THEN utm_campaign END,
          substring(details from 'Product page: /our-products/([a-z0-9-]+)')) slug,
        count(*)::int requests, count(*) FILTER (WHERE confirmed_at IS NOT NULL)::int confirmed, max(created_at) last_at
      FROM shopping_requests WHERE created_at > now() - make_interval(days => $1::int) AND kind='business'
        AND (utm_source='our-products' OR details LIKE '%Product page: /our-products/%') AND request_text NOT ILIKE 'TEST%'
      GROUP BY 1 ORDER BY 2 DESC`, [d])).rows;
    return { days: d, views, requests, note: 'Views are cookie-free server counts with known bots removed. Requests are counted before and after the buyer confirms by email.' };
  }

  /**
   * 24 Dec (a TEST quote request's confirmation never showed in info@): the confirmation emails the site created for
   * quote and find-it requests, last `days` (default 7): sent / failed / skipped with the mail server's error, and
   * whether the person then confirmed. "sent" means the mail server accepted it, not that it reached the inbox. Read only.
   */
  @Get('emails/confirmations')
  async confirmationEmails(@Query('days') days?: string) {
    const d = Math.min(Math.max(Number(days) || 7, 1), 60);
    const byStatus = (await this.db.query(`SELECT kind, status, count(*)::int n FROM email_log
        WHERE kind IN ('request_confirm','alert_confirm','newsletter_confirm') AND sent_at > now() - make_interval(days => $1) GROUP BY 1, 2 ORDER BY 1, 2`, [d])).rows;
    const recent = (await this.db.query(`SELECT l.kind, l.to_email, l.status, l.error, l.provider_message_id, l.sent_at, r.kind request_kind, r.source,
          r.created_at request_at, r.confirmed_at, (r.id IS NULL) request_missing
        FROM email_log l LEFT JOIN shopping_requests r ON r.id::text = l.related_id
        WHERE l.kind='request_confirm' AND l.sent_at > now() - make_interval(days => $1) ORDER BY l.sent_at DESC LIMIT 30`, [d])).rows;
    // A request with no confirmation email logged at all (the mail step never ran).
    const noEmail = (await this.db.query(`SELECT r.id, r.kind, r.source, r.created_at FROM shopping_requests r
        WHERE r.created_at > now() - make_interval(days => $1) AND NOT EXISTS (SELECT 1 FROM email_log l WHERE l.related_id = r.id::text AND l.kind='request_confirm')
        ORDER BY r.created_at DESC LIMIT 30`, [d])).rows;
    return { days: d, byStatus, recent, noEmail };
  }

  /**
   * 23 Dec (owner's section 2 and 11 evidence): figures Admin had no read for. Read only, nothing changes.
   * - pages: cookie-free page views (known bots removed; our own visits are NOT removed) by path, last `days`.
   * - requests: find-it (personal) and business RFQ requests by source, confirmed or not.
   * - optOuts: how soon after our last email each opt-out came. Within 2 minutes is very likely a company's link
   *   scanner opening the unsubscribe link, not a person (the link removed an address on a plain GET until 23 Dec).
   */
  @Get('evidence')
  async evidence(@Query('days') days?: string, @Query('path') path?: string) { return auditEvidence(this.db, Number(days ?? 7), path ?? '/rfq/new'); }

  @Get('whatsapp')
  async whatsappConsents() {
    const r = (await this.db.query(`SELECT source, count(*) FILTER (WHERE withdrawn_at IS NULL)::int live, count(*) FILTER (WHERE withdrawn_at IS NOT NULL)::int withdrawn
      FROM whatsapp_consents GROUP BY source ORDER BY source`)).rows;
    return { bySource: r, number: process.env.WHATSAPP_NUMBER ? 'set in WHATSAPP_NUMBER' : 'default (owner number from 23 Dec)' };
  }

  /** Records an opt-out (the person replied STOP or asked by email). */
  @Post('whatsapp/opt-out') @HttpCode(200)
  async whatsappOptOut(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ phone: z.string().trim().min(6).max(24) }).safeParse(body);
    if (!p.success) throw new BadRequestException();
    const n = await withdrawWhatsappConsent(this.db, p.data.phone);
    await audit(this.db, req.user.id, 'whatsapp_opt_out', 'whatsapp_consents', undefined, { withdrawn: n }, req.ip);
    return { withdrawn: n };
  }

  /** A61 Growth: this week's targets (from real data) and the agent's latest picks and suggestions. */
  @Get('growth')
  async growth() {
    const [targets, history, state, featured, monthly] = await Promise.all([
      this.db.query(`SELECT period_start, metric, baseline::float, target::float, actual::float, basis, updated_at FROM growth_targets WHERE period_start = (SELECT max(period_start) FROM growth_targets) ORDER BY metric`),
      this.db.query(`SELECT period_start, metric, target::float, actual::float FROM growth_targets WHERE period_start > now() - interval '8 weeks' ORDER BY period_start, metric`),
      this.db.query(`SELECT persistent_state s, last_run_at, state FROM agent_definitions WHERE code='A61'`),
      this.db.query(`SELECT slug, title, featured_rank, deal_pct::float FROM products WHERE featured_rank IS NOT NULL ORDER BY featured_rank LIMIT 24`),
      this.db.query(`SELECT month, metric, target::float, actual::float, detail, basis, updated_at FROM monthly_targets ORDER BY month DESC, metric LIMIT 6`),
    ]);
    return { targets: targets.rows, history: history.rows, agent: state.rows[0] ?? null, featured: featured.rows, monthly: monthly.rows };
  }

  /** Products the agents could not publish on their own: keyword-screen flags (A09) or no category match (A10), plus score spread. */
  @Get('products/review')
  async productReview() {
    const [rows, spread] = await Promise.all([
      this.db.query(`SELECT p.id, p.slug, p.title, p.source_category, c.name category, p.opportunity_score::float score, p.compliance->'flags' flags,
          p.score_breakdown->'blockedBy' blocked_by, (SELECT string_agg(DISTINCT o.model, ',') FROM offers o WHERE o.product_id=p.id) models
        FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.status='needs_review' AND NOT p.is_synthetic ORDER BY p.updated_at DESC LIMIT 100`),
      this.db.query(`SELECT status, count(*)::int n, round(avg(opportunity_score)::numeric,1)::float avg_score, max(opportunity_score)::float max_score
        FROM products WHERE NOT is_synthetic GROUP BY status ORDER BY status`),
    ]);
    const threshold = (await this.db.query(`SELECT value::float v FROM business_targets WHERE key='publish_threshold'`)).rows[0]?.v ?? null;
    // Every supplier offer with the inputs that decide whether it can go live (price, margin floor, delivery, category, score).
    const supplierOffers = (await this.db.query(`SELECT p.title, p.status product_status, p.opportunity_score::float score, p.score_breakdown, c.name category,
        o.model, o.status offer_status, o.availability, o.price::float, o.min_price::float, o.shipping_price::float, o.cost_breakdown IS NOT NULL has_costs, o.country_code
      FROM offers o JOIN products p ON p.id=o.product_id LEFT JOIN categories c ON c.id=p.category_id
      WHERE o.model IN ('dropship','print_on_demand') AND NOT o.is_synthetic ORDER BY p.title LIMIT 200`)).rows;
    return { threshold, byStatus: spread.rows, needsReview: rows.rows, supplierOffers };
  }

  /**
   * Description lengths (25 Dec 2026, read-only): how many live, indexable, real products have short, medium or long supplier
   * descriptions, counted on the text with HTML tags and &nbsp; removed. Counts only; no product text is returned.
   */
  @Get('products/description-lengths')
  async descriptionLengths() {
    const rows = (await this.db.query(`WITH t AS (
        SELECT length(btrim(regexp_replace(regexp_replace(coalesce(description,''), '<[^>]*>', ' ', 'g'), '&nbsp;|\\s+', ' ', 'g'))) n,
          (SELECT count(*) FROM product_specs s WHERE s.product_id = p.id) specs
        FROM products p WHERE p.status = 'active' AND p.indexable AND NOT p.is_synthetic AND p.merged_into IS NULL)
      SELECT CASE WHEN n < 120 THEN 'under_120' WHEN n < 300 THEN '120_299' ELSE '300_plus' END bucket,
        count(*)::int products, count(*) FILTER (WHERE specs = 0)::int without_specs
      FROM t GROUP BY 1`)).rows as { bucket: string; products: number; without_specs: number }[];
    const get = (b: string) => rows.find((r) => r.bucket === b) ?? { products: 0, without_specs: 0 };
    const buckets = { under_120: get('under_120'), '120_299': get('120_299'), '300_plus': get('300_plus') };
    const total = rows.reduce((a, r) => a + r.products, 0);
    return { total, buckets, note: 'Active, indexable, non-synthetic products. Length is counted after removing HTML tags and &nbsp;.' };
  }

  /** Owner decision on a flagged product: approve = owner confirms it may be listed (A09 rescores it); reject = excluded. */
  @Post('products/:id/review') @HttpCode(200)
  async reviewProduct(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ decision: z.enum(['approve', 'reject']) }).safeParse(body);
    if (!/^[0-9a-f-]{36}$/.test(id) || !p.success) throw new BadRequestException();
    const r = p.data.decision === 'approve'
      ? await this.db.query(`UPDATE products SET status='pending', updated_at=now(), compliance = compliance || jsonb_build_object('legal', true, 'safety', true, 'reviewedBy', 'owner', 'reviewedAt', now()) WHERE id=$1 AND status='needs_review'`, [id])
      : await this.db.query(`UPDATE products SET status='removed', updated_at=now() WHERE id=$1 AND status='needs_review'`, [id]);
    if (!r.rowCount) throw new NotFoundException();
    await audit(this.db, req.user.id, `product_review_${p.data.decision}`, 'product', id, undefined, req.ip);
    return { ok: true };
  }

  /** Marketing approvals: every post, email campaign and ad the agents drafted. Nothing goes out without the owner's approval here. */
  @Get('marketing')
  async marketing() {
    const env = process.env; const flags = flagsFromEnv(env);
    const [posts, campaigns, spend, subs, cap] = await Promise.all([
      // 28 Dec: waiting posts (draft, approved, failed) are listed in full, soonest first, so a post booked days ahead (the 1 Jan
      // launch) can't drop out behind newer reels and stays rejectable; then the last 7 days of finished posts, newest first.
      this.db.query(`(SELECT id, platform, status, content, disclosure_included, created_at, approved_at, scheduled_for, published_at, platform_post_id, error FROM social_posts
          WHERE status IN ('draft','approved','failed') ORDER BY scheduled_for NULLS LAST, created_at LIMIT 1000)
        UNION ALL
        (SELECT id, platform, status, content, disclosure_included, created_at, approved_at, scheduled_for, published_at, platform_post_id, error FROM social_posts
          WHERE status NOT IN ('draft','approved','failed') AND created_at > now() - interval '7 days' ORDER BY created_at DESC LIMIT 100)`),
      this.db.query(`SELECT id, name, kind, status, payload, daily_budget::float, currency_code, sent_count, platform_ids, error, created_at, approved_at FROM campaigns
        WHERE kind IN ('email','meta_ads') ORDER BY created_at DESC LIMIT 50`),
      this.db.query(`SELECT day, platform, spend::float, currency_code, clicks, link_clicks, impressions, cpc::float, checked_at FROM ad_spend_daily ORDER BY day DESC LIMIT 14`),
      this.db.query(`SELECT count(*) FILTER (WHERE status='opted_in')::int subscribed, count(*) FILTER (WHERE status='opted_out')::int unsubscribed FROM marketing_consent WHERE channel='email'`),
      this.db.query(`SELECT amount::float FROM budgets WHERE key='paid_ads_daily_inr'`),
    ]);
    const has = (k: string) => !!env[k];
    const setup = [
      { channel: 'Facebook Page posts (A33)', ready: flags.SOCIAL_PUBLISHING_ENABLED && has('META_PAGE_ID') && has('META_PAGE_ACCESS_TOKEN'), needs: 'SOCIAL_PUBLISHING_ENABLED=true, META_PAGE_ID, META_PAGE_ACCESS_TOKEN' },
      { channel: 'Instagram posts (A33)', ready: flags.SOCIAL_PUBLISHING_ENABLED && has('META_IG_USER_ID') && has('META_PAGE_ACCESS_TOKEN'), needs: 'META_IG_USER_ID (Instagram business account linked to the Page)' },
      { channel: 'Pinterest Pins (A34)', ready: flags.SOCIAL_PUBLISHING_ENABLED && has('PINTEREST_ACCESS_TOKEN') && has('PINTEREST_BOARD_ID'), needs: 'SOCIAL_PUBLISHING_ENABLED=true, PINTEREST_ACCESS_TOKEN, PINTEREST_BOARD_ID' },
      { channel: 'Email to subscribers (A36)', ready: flags.EMAIL_MARKETING_ENABLED && has('SMTP_PASSWORD'), needs: 'EMAIL_MARKETING_ENABLED=true (SMTP is already set)' },
      { channel: `Meta ads, cap Rs ${cap.rows[0]?.amount ?? 0}/day (A39)`, ready: flags.PAID_ADVERTISING_ENABLED && has('META_ADS_ACCESS_TOKEN') && has('META_AD_ACCOUNT_ID') && has('META_PAGE_ID'), needs: 'PAID_ADVERTISING_ENABLED=true, META_AD_ACCOUNT_ID, META_ADS_ACCESS_TOKEN, META_PAGE_ID' },
    ];
    const auto = (await this.db.query(`SELECT value FROM system_settings WHERE key='social_auto_publish'`)).rows[0]?.value === true;
    return { setup, socialAutoPublish: auto, posts: posts.rows, campaigns: campaigns.rows, spend: spend.rows, subscribers: subs.rows[0], adsDailyCapInr: cap.rows[0]?.amount ?? 0 };
  }

  /** Owner switch: social posts publish without per-post approval (ads and email always need approval). */
  @Patch('settings/social_auto_publish')
  async socialAuto(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ enabled: z.boolean() }).safeParse(body);
    if (!p.success) throw new BadRequestException();
    await this.db.query(`INSERT INTO system_settings (key, value, updated_at, updated_by) VALUES ('social_auto_publish',$1,now(),$2)
      ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now(), updated_by=$2`, [JSON.stringify(p.data.enabled), req.user.id]);
    await audit(this.db, req.user.id, 'social_auto_publish', 'setting', 'social_auto_publish', p.data, req.ip);
    return { ok: true };
  }

  /** 23 Dec: pause only A37's crawling/downloads (they run inside the website process); its emails keep going. */
  /**
   * 23 Dec: Merchant Center feed fixes per item: { "<productId>": { "image": "<url of one of that product's own photos>" } }
   * or { "<productId>": { "exclude": true } }; null removes the item's override. Merged into what is stored. Audited.
   */
  @Patch('settings/merchant_feed_overrides')
  async merchantFeedOverrides(@Body() body: unknown, @Req() req: AReq) {
    const p = z.record(Uuid, z.union([z.object({ image: z.string().url().max(1000).optional(), exclude: z.boolean().optional() }).strict(), z.null()]))
      .refine((v) => Object.keys(v).length > 0 && Object.keys(v).length <= 100).safeParse(body);
    if (!p.success) throw new BadRequestException('Send { "<productId>": { "image": "<url>" } | { "exclude": true } | null }, 1-100 items.');
    for (const [id, v] of Object.entries(p.data)) {
      if (!v?.image) continue;
      const own = (await this.db.query(`SELECT 1 FROM product_images WHERE product_id=$1 AND url=$2`, [id, v.image])).rowCount;
      if (!own) throw new BadRequestException(`${id}: that image is not one of this product's stored photos.`);
    }
    const cur = ((await this.db.query(`SELECT value FROM system_settings WHERE key='merchant_feed_overrides'`)).rows[0]?.value ?? {}) as Record<string, unknown>;
    for (const [id, v] of Object.entries(p.data)) { if (v === null) delete cur[id]; else cur[id] = v; }
    await this.db.query(`INSERT INTO system_settings (key, value, updated_at, updated_by) VALUES ('merchant_feed_overrides',$1,now(),$2)
      ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now(), updated_by=$2`, [JSON.stringify(cur), req.user.id]);
    await audit(this.db, req.user.id, 'merchant_feed_overrides', 'setting', 'merchant_feed_overrides', p.data, req.ip);
    return { ok: true, overrides: cur };
  }

  /** 23 Dec: a product's stored photos, to pick a clean one for the Merchant Center feed. Read only. */
  @Get('products/:id/images')
  async productImages(@Param('id') id: string) {
    if (!Uuid.safeParse(id).success) throw new BadRequestException();
    return { images: (await this.db.query(`SELECT url, sort_order FROM product_images WHERE product_id=$1 ORDER BY sort_order`, [id])).rows };
  }

  @Patch('settings/a37_crawl_paused')
  async a37CrawlPause(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ paused: z.boolean() }).safeParse(body);
    if (!p.success) throw new BadRequestException();
    await this.db.query(`INSERT INTO system_settings (key, value, updated_at, updated_by) VALUES ('a37_crawl_paused',$1,now(),$2)
      ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now(), updated_by=$2`, [JSON.stringify(p.data.paused), req.user.id]);
    await audit(this.db, req.user.id, 'a37_crawl_paused', 'setting', 'a37_crawl_paused', p.data, req.ip);
    return { ok: true, paused: p.data.paused };
  }

  /** Owner 31 Dec (card): queued thread emails sent per hour by the outbox sender, 1-20 (default 8). Admin write, owner's yes. */
  @Patch('settings/owner_outbox_per_hour')
  async outboxPerHourSet(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ perHour: z.number().int().min(1).max(20) }).safeParse(body);
    if (!p.success) throw new BadRequestException();
    await this.db.query(`INSERT INTO system_settings (key, value, updated_at, updated_by) VALUES ('owner_outbox_per_hour',$1,now(),$2)
      ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now(), updated_by=$2`, [JSON.stringify(p.data), req.user.id]);
    await audit(this.db, req.user.id, 'owner_outbox_per_hour', 'setting', 'owner_outbox_per_hour', p.data, req.ip);
    return { ok: true, perHour: p.data.perHour };
  }

  /** 24 Dec (owner: agents work as one team): the market list the agents search after real asks (demand topics for A20 and A37).
   * It steers searches only; supplier emails still cite only real requests. An empty list clears it. */
  @Get('settings/demand_focus')
  async demandFocusGet() {
    return { topics: ((await this.db.query(`SELECT value FROM system_settings WHERE key='demand_focus'`)).rows[0]?.value?.topics ?? []) as string[] };
  }

  @Patch('settings/demand_focus')
  async demandFocusSet(@Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ topics: z.array(z.string().trim().min(3).max(80).regex(/^[\p{L}\p{N} &,./+()'-]+$/u)).max(15) }).safeParse(body);
    if (!p.success) throw new BadRequestException('Give topics: up to 15 short product or service names (3-80 characters, letters, numbers and simple punctuation).');
    const topics = [...new Map(p.data.topics.map((t) => [t.toLowerCase(), t])).values()];
    await this.db.query(`INSERT INTO system_settings (key, value, updated_at, updated_by) VALUES ('demand_focus',$1,now(),$2)
      ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now(), updated_by=$2`, [JSON.stringify({ topics }), req.user.id]);
    await audit(this.db, req.user.id, 'demand_focus', 'setting', 'demand_focus', { topics }, req.ip);
    return { ok: true, topics };
  }

  /** 24 Dec (owner's 75 permanent campaigns): the register with its hand-recorded runs. Results are counted by the worker (campaigns.ts). */
  @Get('marketing/campaigns')
  async marketingCampaigns() {
    return { campaigns: (await this.db.query(`SELECT c.*, (SELECT coalesce(jsonb_agg(jsonb_build_object('at', r.ran_at, 'channel', r.channel, 'evidence', r.evidence) ORDER BY r.ran_at DESC), '[]')
        FROM marketing_campaign_runs r WHERE r.campaign_id=c.id AND NOT r.is_synthetic) runs FROM marketing_campaigns c ORDER BY c.id`)).rows };
  }

  /** Status, next date, lesson or review of one campaign. The daily check flags ACTIVE without recorded work; nothing can be deleted. */
  @Patch('marketing/campaigns/:id')
  async marketingCampaignSet(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    const p = z.object({ status: z.enum(['REGISTERED', 'RESEARCHING', 'READY', 'ACTIVE', 'AWAITING_DEPENDENCY', 'PAUSED', 'UNDER_REVIEW', 'VERIFIED_COMPLETE']).optional(),
      promoted: z.boolean().optional(), dependency: z.string().trim().min(3).max(500).nullable().optional(), nextAction: z.string().trim().min(3).max(500).optional(), nextRunAt: z.iso.datetime({ offset: true }).optional(),
      lessons: z.string().trim().max(1000).optional(), reviewed: z.literal(true).optional() }).strict().safeParse(body);
    if (!/^([1-9]|[1-6][0-9]|7[0-5])$/.test(id) || !p.success || !Object.keys(p.data).length) throw new BadRequestException('Give a campaign from 1 to 75 and at least one valid change.');
    const d = p.data;
    const cur = (await this.db.query(`SELECT dependency FROM marketing_campaigns WHERE id=$1`, [id])).rows[0];
    if (!cur) throw new BadRequestException('Campaign not found.');
    if (d.status === 'AWAITING_DEPENDENCY' && !(d.dependency ?? cur.dependency)) throw new BadRequestException('Say what the campaign is waiting for.');
    if (d.promoted && Number((await this.db.query(`SELECT count(*) n FROM marketing_campaigns WHERE promoted AND id<>$1`, [id])).rows[0].n) >= 8) throw new BadRequestException('8 campaigns are already promoted: stop one first.');
    await this.db.query(`UPDATE marketing_campaigns SET status=coalesce($2,status), promoted=coalesce($3,promoted), dependency=CASE WHEN $4 THEN $5 ELSE dependency END, next_action=coalesce($6,next_action),
      next_run_at=coalesce($7,next_run_at), lessons=coalesce($8,lessons), last_reviewed_at=CASE WHEN $9 THEN now() ELSE last_reviewed_at END, updated_at=now() WHERE id=$1`,
      [id, d.status ?? null, d.promoted ?? null, d.dependency !== undefined, d.dependency ?? null, d.nextAction ?? null, d.nextRunAt ?? null, d.lessons ?? null, d.reviewed === true]);
    await audit(this.db, req.user.id, 'marketing_campaign', 'marketing_campaign', id, d, req.ip);
    return { ok: true };
  }

  @Post('marketing/posts/:id/:action') @HttpCode(200)
  async postAction(@Param('id') id: string, @Param('action') action: string, @Body() body: unknown, @Req() req: AReq) {
    if (!/^[0-9a-f-]{36}$/.test(id) || !['approve', 'reject', 'posted'].includes(action)) throw new BadRequestException();
    const p = z.object({ text: z.string().min(5).max(2000).optional() }).safeParse(body ?? {});
    if (!p.success) throw new BadRequestException();
    const post = (await this.db.query(`SELECT platform, status, content FROM social_posts WHERE id=$1`, [id])).rows[0];
    if (!post) throw new NotFoundException();
    if (!['draft', 'failed', 'approved'].includes(post.status)) throw new BadRequestException(`post is ${post.status}`);
    if (action === 'reject') await this.db.query(`UPDATE social_posts SET status='rejected' WHERE id=$1`, [id]);
    else if (action === 'posted') await this.db.query(`UPDATE social_posts SET status='published', published_at=now(), platform_post_id='posted by owner', approved_by=$2, approved_at=now() WHERE id=$1`, [id, req.user.id]);
    else {
      const content = p.data.text ? { ...post.content, text: p.data.text } : post.content;
      await this.db.query(`UPDATE social_posts SET status='approved', content=$3, approved_by=$2, approved_at=now(), error=NULL WHERE id=$1`, [id, req.user.id, JSON.stringify(content)]);
      const agent = post.platform === 'pinterest' ? 'A34' : 'A33';
      await this.db.query(`INSERT INTO agent_tasks (agent_code, created_by, kind, dedupe_key) VALUES ($1,$2,'run_now',$3) ON CONFLICT (dedupe_key) DO NOTHING`, [agent, req.user.id, `publish:${id}`]);
    }
    await audit(this.db, req.user.id, `social_post_${action}`, 'social_post', id, p.data, req.ip);
    return { ok: true };
  }

  @Post('marketing/campaigns/:id/:action') @HttpCode(200)
  async campaignAction(@Param('id') id: string, @Param('action') action: string, @Req() req: AReq) {
    if (!/^[0-9a-f-]{36}$/.test(id) || !['approve', 'reject', 'stop'].includes(action)) throw new BadRequestException();
    const c = (await this.db.query(`SELECT kind, status, platform_ids FROM campaigns WHERE id=$1 AND kind IN ('email','meta_ads')`, [id])).rows[0];
    if (!c) throw new NotFoundException();
    if (action === 'approve') {
      if (c.status !== 'draft' && c.status !== 'failed') throw new BadRequestException(`campaign is ${c.status}`);
      await this.db.query(`UPDATE campaigns SET status='approved', approved_by=$2, approved_at=now(), error=NULL, updated_at=now() WHERE id=$1`, [id, req.user.id]);
      await this.db.query(`INSERT INTO agent_tasks (agent_code, created_by, kind, dedupe_key) VALUES ($1,$2,'run_now',$3) ON CONFLICT (dedupe_key) DO NOTHING`, [c.kind === 'email' ? 'A36' : 'A39', req.user.id, `campaign:${id}:${Date.now()}`]);
    } else if (action === 'reject') {
      if (!['draft', 'approved', 'failed'].includes(c.status)) throw new BadRequestException(`campaign is ${c.status}`);
      await this.db.query(`UPDATE campaigns SET status='rejected', updated_at=now() WHERE id=$1`, [id]);
    } else {
      // Stop: pause a running Meta campaign now (deterministic, no agent involved) or stop an email mid-send.
      if (c.kind === 'meta_ads' && c.platform_ids?.campaign && ['active', 'paused'].includes(c.status)) await setAdStatus(process.env, c.platform_ids.campaign, 'PAUSED');
      await this.db.query(`UPDATE campaigns SET status='ended', ends_at=now(), updated_at=now() WHERE id=$1`, [id]);
    }
    await audit(this.db, req.user.id, `campaign_${action}`, 'campaign', id, undefined, req.ip);
    return { ok: true };
  }

  /** Launch status: every switch and dependency the storefront and checkout need, read from this deploy's env (names and on/off only, never values). */
  @Get('launch-status')
  async launchStatus() {
    const env = process.env; const flags = flagsFromEnv(env);
    const has = (k: string) => !!env[k];
    const [ready, countries, counts, feeds] = await Promise.all([
      this.db.query(`SELECT value FROM system_settings WHERE key='direct_sale_readiness'`),
      this.db.query(`SELECT code FROM countries WHERE direct_sales_enabled ORDER BY code`),
      this.db.query(`SELECT count(*) FILTER (WHERE o.status='active' AND o.model IN ('affiliate','software_affiliate'))::int live_affiliate_offers,
          count(*) FILTER (WHERE o.status='active' AND o.model IN ('dropship','print_on_demand','digital'))::int live_direct_offers,
          count(*) FILTER (WHERE o.model IN ('dropship','print_on_demand') AND o.price = 0)::int unpriced_direct_offers FROM offers o WHERE NOT o.is_synthetic`),
      this.db.query(`SELECT count(*) FILTER (WHERE last_run_at IS NULL)::int never_run, count(*)::int total FROM product_feeds WHERE enabled`),
    ]);
    const r = ready.rows[0]?.value ?? {};
    const paypalMode = !has('PAYPAL_CLIENT_ID') || !has('PAYPAL_CLIENT_SECRET') ? 'not configured' : env.PAYPAL_ENV === 'live' && flags.PAYPAL_LIVE_ENABLED ? 'live' : 'sandbox';
    const checks = [
      { item: 'AFFILIATE_ENABLED (affiliate products can go live)', ok: flags.AFFILIATE_ENABLED },
      { item: 'DROPSHIPPING_ENABLED (supplier products import and can be sold)', ok: flags.DROPSHIPPING_ENABLED },
      { item: `PayPal checkout: ${paypalMode}`, ok: paypalMode !== 'not configured', note: paypalMode === 'sandbox' ? 'test payments only; live needs PAYPAL_ENV=live and PAYPAL_LIVE_ENABLED=true' : undefined },
      { item: 'PAYPAL_WEBHOOK_ID (refunds, disputes)', ok: has('PAYPAL_WEBHOOK_ID') },
      { item: 'Direct-sale readiness: supplier ordering tested', ok: !!r.supplierOrderingVerified },
      { item: 'Direct-sale readiness: return responsibility', ok: !!r.returnResponsibilityEstablished },
      { item: 'Direct-sale readiness: tax addressed', ok: !!r.taxRequirementsAddressed },
      { item: `Direct-sale readiness: funding limits (max order ${Number(r.maxOrderValueUsd ?? 0)} USD)`, ok: !!r.fundingLimitsConfigured && Number(r.maxOrderValueUsd) > 0 },
      { item: `Countries open for direct sales: ${countries.rows.map((c) => c.code).join(', ') || 'none'}`, ok: countries.rowCount! > 0 },
      { item: 'Email (SMTP_USER, SMTP_PASSWORD)', ok: has('SMTP_USER') && has('SMTP_PASSWORD') },
      { item: 'SHIPPING_TIME_TEXT (shown at checkout)', ok: has('SHIPPING_TIME_TEXT') },
      { item: 'Returns policy (30 days, owner-approved 17 Dec)', ok: true },
      { item: 'Imports running (FEEDS_PAUSED not set)', ok: !flags_paused(env) },
    ];
    return { checks, offers: counts.rows[0], feeds: feeds.rows[0], flags: Object.fromEntries(MODULE_FLAGS.map((f) => [f, flags[f]])) };
  }

  @Get('settings')
  async settings() {
    const [s, budgets, targets, integrations] = (await Promise.all([
      this.db.query(`SELECT key, value, updated_at FROM system_settings ORDER BY key`),
      this.db.query(`SELECT key, amount::float, currency_code FROM budgets ORDER BY key`),
      this.db.query(`SELECT key, value::float, unit, note FROM business_targets ORDER BY key`),
      this.db.query(`SELECT integration, secret_ref, status, verified_at FROM integration_credentials ORDER BY integration`),
    ])).map((r) => r.rows);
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

  /** Email self-test: SMTP login, one test message to the mailbox itself, and SPF/DKIM/DMARC records. */
  @Post('email/selftest')
  @HttpCode(200)
  async emailSelfTest(@Req() req: AReq) {
    const env = process.env; const c = smtpConfig(env);
    const steps: { step: string; ok: boolean; detail?: string }[] = [];
    if (!c) return { ok: false, steps: [{ step: 'credentials', ok: false, detail: 'set SMTP_USER and SMTP_PASSWORD in Hostinger environment variables' }] };
    const v = await verifySmtp(env);
    steps.push({ step: `sign in to ${c.host}:${c.port}`, ok: v.ok, detail: v.ok ? `as ${c.user}` : v.error });
    if (v.ok) {
      const s = await sendMail(this.db, env, { kind: 'selftest', to: c.user, subject: `${env.BRAND_NAME ?? 'BuySense'} email test`, text: 'This is a test message from your site\'s admin self-test. If you can read it, outgoing email works.' });
      steps.push({ step: `send a test message to ${c.user}`, ok: s.status === 'sent', detail: s.status === 'sent' ? 'check the inbox (and spam folder)' : s.error });
    }
    const domain = c.user.split('@')[1];
    const d = await checkMailDns(domain);
    steps.push({ step: 'SPF record', ok: d.spfIncludesHostinger, detail: d.spf ?? 'missing' });
    steps.push({ step: 'DKIM record', ok: d.dkimSelectors.length > 0, detail: d.dkimSelectors.length ? d.dkimSelectors.join(', ') : 'missing' });
    steps.push({ step: 'DMARC record', ok: !!d.dmarc, detail: d.dmarc ?? 'missing' });
    const ok = steps.every((x) => x.ok);
    await this.db.query(`INSERT INTO integration_credentials (integration, secret_ref, status, verified_at, notes) VALUES ('smtp','env:SMTP_*',$1,CASE WHEN $2 THEN now() END,'email self-test')
      ON CONFLICT (integration) DO UPDATE SET status=EXCLUDED.status, notes=EXCLUDED.notes, verified_at=COALESCE(EXCLUDED.verified_at, integration_credentials.verified_at)`, [steps[0].ok && steps[1]?.ok ? 'verified' : 'failed', !!(steps[0].ok && steps[1]?.ok)]);
    await audit(this.db, req.user.id, 'email_selftest', 'integration', 'smtp', { ok, steps }, req.ip);
    return { ok, steps };
  }

  /** Cuelinks API v3 self-test: real calls with CUELINKS_API_KEY. Converts one link and reads transactions; changes nothing at Cuelinks. */
  @Post('affiliate/cuelinks/selftest')
  @HttpCode(200)
  async cuelinksSelfTest(@Req() req: AReq) {
    const c = cuelinksConfig(process.env);
    const steps: { step: string; ok: boolean; detail?: string }[] = [];
    if (!c) return { ok: false, steps: [{ step: 'credentials', ok: false, detail: 'set CUELINKS_API_KEY (and CUELINKS_CHANNEL_ID) in Hostinger environment variables' }] };
    steps.push({ step: 'channel id', ok: c.channelId !== null, detail: c.channelId ? String(c.channelId) : 'CUELINKS_CHANNEL_ID not set; links would go to the default channel' });
    const run = async (step: string, f: () => Promise<string>) => {
      try { steps.push({ step, ok: true, detail: await f() }); return true; } catch (e) { steps.push({ step, ok: false, detail: (e as Error).message }); return false; }
    };
    const pinged = await run('sign in (GET /ping)', async () => { const p = await cuelinksPing(c); const cur = (p as { publisher?: { currency?: string } }).publisher?.currency; return cur ? `key accepted, account currency ${cur}` : 'key accepted'; });
    let converted = false;
    if (pinged) {
      await run('campaign search (read:campaigns)', async () => { const r = await cuelinksCampaigns(c, 'amazon'); return `${r.data?.length ?? 0} campaigns match "amazon"`; });
      converted = await run('convert a link (write:links)', async () => {
        const r = await cuelinksConvert(c, 'https://www.amazon.in/', 'selftest');
        const host = new URL(r.tracking_url).hostname;
        if (!CUELINKS_LINK_HOSTS.some((h) => host === h || host.endsWith('.' + h))) throw new Error(`unexpected tracking host ${host}`);
        return `affiliated=${r.affiliated}${r.campaign ? `, campaign ${r.campaign.name}` : ''}, host ${host}`;
      });
      await run('read transactions (read:transactions)', async () => { const t = await cuelinksTransactionsSince(c, new Date(Date.now() - 30 * 86400_000).toISOString(), 1); return `${t.length} transactions updated in the last 30 days`; });
    }
    const ok = steps.every((x) => x.ok);
    const verified = pinged && converted;
    if (verified) await markCuelinksIntegrated(this.db, c.channelId);
    await this.db.query(`INSERT INTO integration_credentials (integration, secret_ref, status, verified_at, notes) VALUES ('cuelinks','env:CUELINKS_*',$1,CASE WHEN $2 THEN now() END,'api v3 self-test')
      ON CONFLICT (integration) DO UPDATE SET status=EXCLUDED.status, notes=EXCLUDED.notes, verified_at=COALESCE(EXCLUDED.verified_at, integration_credentials.verified_at)`, [verified ? 'verified' : 'failed', verified]);
    await audit(this.db, req.user.id, 'cuelinks_selftest', 'integration', 'cuelinks', { ok, steps }, req.ip);
    return { ok, steps };
  }

  /** Awin self-test: real API calls with AWIN_API_TOKEN / AFF_AWIN (/ AWIN_FEED_KEY). On success, joined advertisers are synced as programmes with link templates. */
  @Post('affiliate/awin/selftest')
  @HttpCode(200)
  async awinSelfTest(@Req() req: AReq) {
    const env = process.env; const c = awinConfig(env);
    const steps: { step: string; ok: boolean; detail?: string }[] = [];
    if (!c) return { ok: false, steps: [{ step: 'credentials', ok: false, detail: 'set AWIN_API_TOKEN and AFF_AWIN (your numeric publisher id) in Hostinger environment variables' }] };
    let joined: Awaited<ReturnType<typeof awinJoinedProgrammes>> | null = null;
    try { joined = await awinJoinedProgrammes(c); steps.push({ step: 'joined programmes (API token)', ok: true, detail: `${joined.length} joined` }); }
    catch (e) { steps.push({ step: 'joined programmes (API token)', ok: false, detail: (e as Error).message }); }
    if (joined) {
      const s = await syncAwinProgrammes(this.db, joined);
      steps.push({ step: 'programmes and link templates saved', ok: true, detail: `${s.joined} joined, ${s.created} new, ${s.suspended} no longer joined (suspended)` });
      try { const t = await awinRecentTransactions(c, new Date(), 7); steps.push({ step: 'transactions (last 7 days)', ok: true, detail: `${t.length} found` }); }
      catch (e) { steps.push({ step: 'transactions (last 7 days)', ok: false, detail: (e as Error).message }); }
      if (c.feedKey) {
        try { const f = await awinFeedList(c); const r = await syncAwinFeeds(this.db, f); steps.push({ step: 'product feed list (AWIN_FEED_KEY)', ok: true, detail: `${f.length} feeds listed; ${r.registered} registered, ${r.updated} updated, ${r.disabled} disabled` }); }
        catch (e) { steps.push({ step: 'product feed list (AWIN_FEED_KEY)', ok: false, detail: (e as Error).message }); }
      } else steps.push({ step: 'product feed list', ok: false, detail: 'AWIN_FEED_KEY not set (Awin → Toolbox → Create-a-Feed shows the key)' });
    }
    const ok = steps.every((x) => x.ok); const verified = !!joined;
    if (verified) await satisfy(this.db, 'commission report imported or network reporting API configured');
    await this.db.query(`INSERT INTO integration_credentials (integration, secret_ref, status, verified_at, notes) VALUES ('awin','env:AWIN_API_TOKEN,AFF_AWIN,AWIN_FEED_KEY',$1,CASE WHEN $2 THEN now() END,'api self-test')
      ON CONFLICT (integration) DO UPDATE SET status=EXCLUDED.status, notes=EXCLUDED.notes, verified_at=COALESCE(EXCLUDED.verified_at, integration_credentials.verified_at)`, [verified ? 'verified' : 'failed', verified]);
    await audit(this.db, req.user.id, 'awin_selftest', 'integration', 'awin', { ok, steps }, req.ip);
    return { ok, steps };
  }

  /** Admitad self-test: OAuth client credentials, ad space, connected programmes (saved with link templates), recent actions. */
  @Post('affiliate/admitad/selftest')
  @HttpCode(200)
  async admitadSelfTest(@Req() req: AReq) {
    const c = admitadConfig(process.env);
    const steps: { step: string; ok: boolean; detail?: string }[] = [];
    if (!c) return { ok: false, steps: [{ step: 'credentials', ok: false, detail: 'set ADMITAD_CLIENT_ID and ADMITAD_CLIENT_SECRET in Hostinger environment variables' }] };
    const step = async (name: string, f: () => Promise<string>) => { try { steps.push({ step: name, ok: true, detail: await f() }); return true; } catch (e) { steps.push({ step: name, ok: false, detail: (e as Error).message }); return false; } };
    let token = ''; let wid = 0;
    if (await step('sign in (client credentials)', async () => { token = await admitadToken(c); return `token issued; scopes granted: ${admitadGrantedScopes || 'not reported'}`; })
      && await step('ad space', async () => { const w = await admitadWebsite(c, token); wid = w.id; return `${w.name} (id ${w.id})`; })
      && await step('ad space reachable with these credentials', async () => { const l = await admitadConnectedProgrammes(c, token, wid); return `${l.length} connected programmes visible`; })) {
      await step('connected programmes saved with link templates', async () => { const s = await syncAdmitadProgrammes(this.db, await admitadConnectedProgrammes(c, token, wid)); return `${s.connected} connected, ${s.created} new, ${s.suspended} no longer connected, ${s.noLink} without a link`; });
      await step('statistics (last 90 days)', async () => `${(await admitadActions(c, token, wid, null, new Date())).length} actions`);
    }
    const ok = steps.every((x) => x.ok); const verified = steps.some((x) => x.step.startsWith('connected programmes saved') && x.ok);
    if (verified) await satisfy(this.db, 'commission report imported or network reporting API configured');
    await this.db.query(`INSERT INTO integration_credentials (integration, secret_ref, status, verified_at, notes) VALUES ('admitad','env:ADMITAD_*',$1,CASE WHEN $2 THEN now() END,'api self-test')
      ON CONFLICT (integration) DO UPDATE SET status=EXCLUDED.status, notes=EXCLUDED.notes, verified_at=COALESCE(EXCLUDED.verified_at, integration_credentials.verified_at)`, [verified ? 'verified' : 'failed', verified]);
    await audit(this.db, req.user.id, 'admitad_selftest', 'integration', 'admitad', { ok, steps }, req.ip);
    return { ok, steps };
  }

  /**
   * Supplier self-test (CJdropshipping, Printful, Printify): signs in with the env token, reads the first two of the owner's
   * products with our cost and delivery cost, then saves the supplier (verified, ordering not verified) and one API feed for
   * SUPPLIER_SHIP_TO (default US). A06 imports that feed only while DROPSHIPPING_ENABLED=true. Places no orders.
   */
  @Post('suppliers/:code/selftest')
  @HttpCode(200)
  async supplierSelfTest(@Param('code') code: string, @Req() req: AReq) {
    if (!(code in SUPPLIERS)) throw new NotFoundException('unknown supplier');
    const sc = code as SupplierCode; const s = SUPPLIERS[sc]; const env = process.env;
    // One feed per delivery country (delivery cost differs); SUPPLIER_SHIP_TO may list several, e.g. "US,GB,CA,AU".
    const countries = [...new Set((env.SUPPLIER_SHIP_TO ?? 'US').toUpperCase().split(/[\s,]+/).filter((c) => /^[A-Z]{2}$/.test(c)))].slice(0, 8);
    const country = countries[0] ?? 'US';
    const steps: { step: string; ok: boolean; detail?: string }[] = [];
    if (!env[s.env]) return { ok: false, steps: [{ step: 'credentials', ok: false, detail: `set ${s.env} in Hostinger environment variables` }] };
    let read = false;
    try {
      const page = await supplierItems(sc, env, country, 0, 2);
      read = true;
      steps.push({ step: `sign in and read your ${s.name} products`, ok: true, detail: `${page.total} products in your account` });
      steps.push({ step: `cost and delivery to ${country} (first ${page.items.length})`, ok: page.total === 0 || page.items.length > 0,
        detail: page.items.map((i) => `${i.title.slice(0, 40)}: cost $${i.price.toFixed(2)}, delivery ${i.shipping == null ? 'unknown (not priced)' : '$' + i.shipping.toFixed(2)}`).join('; ') || (sc === 'cj' ? 'no products yet: add products to "My Products" in CJ first' : 'no products yet: create products in your store first') });
    } catch (e) { steps.push({ step: `sign in and read your ${s.name} products`, ok: false, detail: (e as Error).message.slice(0, 300) }); }
    if (read) {
      const made: string[] = [];
      for (const c of countries.length ? countries : ['US']) {
        const known = (await this.db.query(`SELECT 1 FROM countries WHERE code=$1`, [c])).rowCount;
        if (!known) { made.push(`${c}: unknown country code`); continue; }
        const f = await ensureSupplierFeed(this.db, sc, c);
        made.push(`${c} ${f.created ? 'created' : 'already registered'}`);
      }
      steps.push({ step: 'supplier and product feeds saved', ok: true, detail: `${made.join(', ')}; imports run ${flagsFromEnv(env).DROPSHIPPING_ENABLED ? 'on the next ticks' : 'only after DROPSHIPPING_ENABLED=true is set (it is NOT set now)'}` });
    }
    const ok = steps.every((x) => x.ok);
    await this.db.query(`INSERT INTO integration_credentials (integration, secret_ref, status, verified_at, notes) VALUES ($1,$2,$3,CASE WHEN $4 THEN now() END,'api self-test')
      ON CONFLICT (integration) DO UPDATE SET status=EXCLUDED.status, notes=EXCLUDED.notes, verified_at=COALESCE(EXCLUDED.verified_at, integration_credentials.verified_at)`,
      [`supplier_${sc}`, `env:${s.env}`, read ? 'verified' : 'failed', read]);
    await audit(this.db, req.user.id, 'supplier_selftest', 'integration', sc, { ok, steps }, req.ip);
    return { ok, steps };
  }

  // ─── Orders: manual fulfilment of direct sales (S7, S15; automatic supplier ordering stays off) ───
  @Get('orders')
  async orders(@Query('status') status?: string) {
    const st = status && /^[a-z_]{3,30}$/.test(status) ? status : null;
    const rows = (await this.db.query(`SELECT o.id, o.email, o.country_code, o.currency_code, o.subtotal::float subtotal, o.shipping::float shipping, o.total::float total,
        o.status, o.payment_mode, o.created_at, o.paid_at, o.shipped_at, o.delivered_at, o.fulfilment_note, o.is_synthetic,
        coalesce((SELECT json_agg(json_build_object('id', so.id, 'supplier', s.name, 'status', so.status, 'reference', so.supplier_reference, 'cost', so.cost, 'currency', so.currency_code,
          'tracking', (SELECT json_agg(json_build_object('carrier', t.carrier, 'number', t.tracking_number, 'url', t.tracking_url)) FROM shipment_tracking t WHERE t.supplier_order_id=so.id)))
          FROM supplier_orders so JOIN suppliers s ON s.id=so.supplier_id WHERE so.order_id=o.id), '[]') supplier_orders
      FROM orders o WHERE ($1::text IS NULL AND o.status NOT IN ('created','payment_pending','cancelled') OR o.status=$1)
      ORDER BY o.created_at DESC LIMIT 200`, [st])).rows;
    for (const r of rows) r.lines = await orderLines(this.db, r.id);
    return rows;
  }

  /** Shipping address is decrypted only for this admin view, and every view is audited. */
  @Get('orders/:id/address')
  async orderAddress(@Param('id') id: string, @Req() req: AReq) {
    Uuid.parse(id);
    const o = (await this.db.query(`SELECT shipping_address_enc FROM orders WHERE id=$1`, [id])).rows[0];
    if (!o) throw new NotFoundException();
    await audit(this.db, req.user.id, 'order_address_view', 'order', id, undefined, req.ip);
    return o.shipping_address_enc ? JSON.parse(decrypt(o.shipping_address_enc)) : null;
  }

  @Post('orders/:id/supplier-order')
  async recordSupplierOrder(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    Uuid.parse(id);
    const p = z.object({ supplierId: Uuid, reference: z.string().min(2).max(100), cost: z.number().min(0).max(100000), currency: z.string().regex(/^[A-Z]{3}$/).default('USD') }).safeParse(body);
    if (!p.success) throw new BadRequestException(p.error.issues.map((i) => i.message).join('; '));
    const o = (await this.db.query(`SELECT status FROM orders WHERE id=$1`, [id])).rows[0];
    if (!o) throw new NotFoundException();
    if (!['paid', 'fulfilment_pending', 'forwarded'].includes(o.status)) throw new BadRequestException(`order is ${o.status}; only paid orders can be forwarded`);
    const so = (await this.db.query(`INSERT INTO supplier_orders (order_id, supplier_id, idempotency_key, status, supplier_reference, cost, currency_code, placed_at)
        VALUES ($1,$2,$3,'placed',$4,$5,$6,now()) ON CONFLICT (idempotency_key) DO UPDATE SET supplier_reference=EXCLUDED.supplier_reference, cost=EXCLUDED.cost RETURNING id`,
      [id, p.data.supplierId, `${id}:${p.data.supplierId}`, p.data.reference, p.data.cost, p.data.currency])).rows[0].id;
    await this.db.query(`UPDATE orders SET status='forwarded' WHERE id=$1 AND status IN ('paid','fulfilment_pending')`, [id]);
    await this.db.query(`UPDATE owner_actions SET status='done', resolved_at=now() WHERE dedupe_key=$1 AND status IN ('open','in_progress')`, [`order-paid:${id}`]).catch(() => null);
    await audit(this.db, req.user.id, 'supplier_order_recorded', 'order', id, { supplierOrderId: so, reference: p.data.reference, cost: p.data.cost }, req.ip);
    return { ok: true, supplierOrderId: so };
  }

  @Post('orders/:id/tracking')
  async addTracking(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    Uuid.parse(id);
    const p = z.object({ supplierOrderId: Uuid, carrier: z.string().min(2).max(60), trackingNumber: z.string().min(4).max(60),
      trackingUrl: z.string().url().max(500).refine((u) => u.startsWith('https://'), 'https only').optional(), notifyCustomer: z.boolean().default(true) }).safeParse(body);
    if (!p.success) throw new BadRequestException(p.error.issues.map((i) => i.message).join('; '));
    const so = (await this.db.query(`SELECT id FROM supplier_orders WHERE id=$1 AND order_id=$2`, [p.data.supplierOrderId, id])).rows[0];
    if (!so) throw new NotFoundException('supplier order not found for this order');
    await this.db.query(`INSERT INTO shipment_tracking (supplier_order_id, carrier, tracking_number, tracking_url, status) VALUES ($1,$2,$3,$4,'in_transit')`,
      [so.id, p.data.carrier, p.data.trackingNumber, p.data.trackingUrl ?? null]);
    await this.db.query(`UPDATE supplier_orders SET status='shipped' WHERE id=$1`, [so.id]);
    await this.db.query(`UPDATE orders SET status='shipped', shipped_at=coalesce(shipped_at, now()) WHERE id=$1 AND status IN ('paid','fulfilment_pending','forwarded')`, [id]);
    const mail = p.data.notifyCustomer ? await sendOrderShipped(this.db, process.env, id, p.data) : null;
    await audit(this.db, req.user.id, 'tracking_added', 'order', id, { carrier: p.data.carrier, mail: mail?.status }, req.ip);
    return { ok: true, email: mail?.status ?? 'not sent' };
  }

  @Post('orders/:id/status')
  async setOrderStatus(@Param('id') id: string, @Body() body: unknown, @Req() req: AReq) {
    Uuid.parse(id);
    const p = z.object({ status: z.enum(['delivered', 'refund_pending', 'cancelled']), note: z.string().max(500).optional() }).safeParse(body);
    if (!p.success) throw new BadRequestException('status must be delivered, refund_pending or cancelled');
    const allowed: Record<string, string[]> = { delivered: ['shipped', 'forwarded'], refund_pending: ['paid', 'fulfilment_pending', 'forwarded', 'shipped', 'delivered'], cancelled: ['created', 'payment_pending'] };
    const r = await this.db.query(`UPDATE orders SET status=$2, delivered_at=CASE WHEN $2='delivered' THEN now() ELSE delivered_at END,
        fulfilment_note=coalesce($4, fulfilment_note) WHERE id=$1 AND status = ANY($3::text[]) RETURNING email`, [id, p.data.status, allowed[p.data.status], p.data.note ?? null]);
    if (!r.rowCount) throw new BadRequestException(`cannot move this order to ${p.data.status} from its current status${p.data.status === 'cancelled' ? ' (a paid order is refunded, not cancelled)' : ''}`);
    if (p.data.status === 'refund_pending') await this.db.query(`INSERT INTO agent_tasks (agent_code, created_by, kind, dedupe_key) VALUES ('A44','api','run_now',$1) ON CONFLICT (dedupe_key) DO NOTHING`, [`a44-refund:${id}`]);
    await audit(this.db, req.user.id, 'order_status', 'order', id, p.data, req.ip);
    return { ok: true, note: p.data.status === 'refund_pending' ? 'Issue the refund in PayPal (Activity → the payment → Refund); the PayPal webhook then marks the order refunded.' : undefined };
  }

  // ─── Product feeds (S8, AC3) ───
  @Get('feeds')
  async feeds() {
    return (await this.db.query(`SELECT f.id, f.name, f.merchant_name, f.model, f.format, f.url, f.country_code, f.default_currency, f.enabled, f.links_are_tracked,
        f.usage_authorisation, f.image_usage_rights, f.max_rows_per_run, f.resume_offset, f.last_run_at, f.last_status, f.default_commission_rate::float,
        b.rows_seen, b.rows_created, b.rows_updated, b.rows_rejected, b.status AS batch_status
      FROM product_feeds f LEFT JOIN import_batches b ON b.id=f.last_batch_id ORDER BY f.created_at`)).rows;
  }

  /** 28 Dec (UK shop count): read-only. Offers of one country by feed and status, and why active offers are not shown
   *  (product off sale or merged). Stale offers carry no change time, so last_seen is their last verification. */
  @Get('feeds/offers')
  async feedOffers(@Query('country') country?: string) {
    const c = z.string().regex(/^[A-Za-z]{2}$/).safeParse(country);
    if (!c.success) throw new BadRequestException('country must be a two-letter code');
    return (await this.db.query(`SELECT coalesce(f.name, '(no feed)') feed, o.status,
        count(*)::int offers,
        count(*) FILTER (WHERE o.status='active' AND p.status='active' AND p.merged_into IS NULL)::int shown,
        count(*) FILTER (WHERE p.status <> 'active')::int product_not_active,
        count(*) FILTER (WHERE p.merged_into IS NOT NULL)::int product_merged,
        min(o.last_verified_at) first_seen_last, max(o.last_verified_at) last_seen, max(o.imported_at) last_imported
      FROM offers o JOIN products p ON p.id=o.product_id
      LEFT JOIN import_batches b ON b.id=o.import_batch_id LEFT JOIN product_feeds f ON f.id=b.feed_id
      WHERE o.country_code=$1 AND NOT o.is_synthetic
      GROUP BY 1, 2 ORDER BY 1, 2`, [c.data.toUpperCase()])).rows;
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
      programmeId: Uuid.optional(),
    }).safeParse(body);
    if (!p.success) throw new BadRequestException(p.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    const host = new URL(p.data.url).hostname;
    if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.)/.test(host) || host.endsWith('.internal')) throw new BadRequestException('private addresses are not allowed');
    const d = p.data;
    const id = (await this.db.query(`INSERT INTO product_feeds (name, merchant_name, model, format, url, auth_header_env, json_path, field_mapping, country_code, default_currency,
        links_are_tracked, usage_authorisation, image_usage_rights, max_rows_per_run, default_commission_rate, programme_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING id`,
      [d.name, d.merchantName, d.model, d.format, d.url, d.authHeaderEnv ?? null, d.jsonPath ?? null, JSON.stringify(d.fieldMapping ?? {}), d.country, d.currency,
       d.linksAreTracked, d.usageAuthorisation, d.imageUsageRights ?? null, d.maxRowsPerRun, d.defaultCommissionRate ?? null, d.programmeId ?? null])).rows[0].id;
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

  /** S27 security overview (15 Dec 2026): last 7 days of probes, blocks, lockouts, click bursts; and the address the
   *  server sees for this request, so the owner can confirm visitors are told apart (shield limits are per address). */
  @Get('security/summary')
  async securitySummary(@Req() req: Request) {
    const byDay = (await this.db.query(`SELECT to_char(date_trunc('day', at), 'YYYY-MM-DD') AS "day", kind, count(*)::int n, count(DISTINCT ip_hash)::int sources
      FROM security_events WHERE at > now() - interval '7 days' GROUP BY 1, 2 ORDER BY 1 DESC, 2`)).rows;
    const topPaths = (await this.db.query(`SELECT path, count(*)::int n FROM security_events WHERE kind='probe' AND at > now() - interval '7 days'
      GROUP BY 1 ORDER BY 2 DESC LIMIT 15`)).rows;
    const recent = (await this.db.query(`SELECT at, kind, ip_hash, path, left(ua, 120) ua, detail FROM security_events ORDER BY at DESC LIMIT 50`)).rows;
    const auth = (await this.db.query(`SELECT action, count(*)::int n FROM audit_logs WHERE action IN ('login','login_failed','mfa_failed','mfa_verified')
      AND at > now() - interval '7 days' GROUP BY 1 ORDER BY 1`)).rows;
    const clickSources = (await this.db.query(`SELECT ip_hash, count(*)::int clicks, bool_or(is_bot) any_bot, min(clicked_at) first, max(clicked_at) last
      FROM affiliate_clicks WHERE ip_hash IS NOT NULL AND NOT internal AND clicked_at > now() - interval '7 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 10`)).rows;
    const ip = req.ip ?? '';
    const privateIp = /^(::ffff:)?(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^::1$/.test(ip);
    return { yourAddressAsSeen: ip, visitorsToldApart: !privateIp, byDay, topProbePaths: topPaths, auth7d: auth, topClickSources7d: clickSources, recent };
  }
}
