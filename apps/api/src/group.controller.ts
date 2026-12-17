// Group CEO channel for BuySense (contract "group-status/1", same shape as VideoAdda, GameHub and APNAYAN).
// GET  /api/group/status       read-only health, every agent (state, 24 h runs/failures/cost) and aggregate KPIs
// GET  /api/group/tasks        task inbox (?status=&agent=)
// POST /api/group/tasks        create (idempotent on id)
// POST /api/group/tasks/:id    accept / reject / progress / complete with outcome and evidence
// Auth: "Authorization: Bearer <GROUP_API_SECRET>". Without a 24+ char secret every route answers 404.
// Only aggregate numbers leave the server: no customer names, emails, addresses or order details.
import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import type pg from 'pg';
import { randomUUID } from 'node:crypto';
import { financeSummary, catalogueCounts, trafficSummary, agentSummary } from '@gacp/db';
import { InjectPool } from './db.js';
import { TaskError, applyUpdate, clip, secretOk } from './group-core.js';

const DAY = 86_400_000;
const TASK_COLS = `id, agent, title, instruction, kpi, due_at "dueAt", status, response, outcome, evidence, history, created_by "createdBy", created_at "createdAt", updated_at "updatedAt"`;

@Controller('group')
export class GroupController {
  constructor(@InjectPool() private db: pg.Pool) {}

  private guard(req: Request) {
    if (!secretOk(req.get('authorization'), process.env.GROUP_API_SECRET)) throw new NotFoundException();
  }

  @Get('status')
  async status(@Req() req: Request) {
    this.guard(req);
    const now = new Date();
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const yStart = new Date(dayStart.getTime() - DAY);
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const agents = (await this.db.query(`
      SELECT d.code, d.name, d.department, d.state, d.enabled, d.paused, d.unmet_requirements, d.last_run_at, d.last_success_at, d.next_run_at,
             (SELECT count(*)::int FROM agent_runs r WHERE r.agent_code=d.code AND r.started_at > now() - interval '24 hours') runs24h,
             (SELECT count(*)::int FROM agent_runs r WHERE r.agent_code=d.code AND r.status='failed' AND r.started_at > now() - interval '24 hours') failures24h,
             (SELECT r.error FROM agent_runs r WHERE r.agent_code=d.code AND r.status='failed' ORDER BY r.started_at DESC LIMIT 1) last_error,
             (SELECT coalesce(sum(cost_usd),0)::float FROM agent_costs c WHERE c.agent_code=d.code AND c.incurred_at > now() - interval '24 hours') cost24h_usd
        FROM agent_definitions d ORDER BY d.code`)).rows;
    const list = agents.map((a) => ({
      id: `buysense.${a.code}`, name: a.name, group: a.department, enabled: a.enabled && !a.paused, status: a.state,
      lastRunAt: a.last_run_at, lastSuccessAt: a.last_success_at, nextRunAt: a.next_run_at, lastError: a.last_error,
      missingConnections: a.unmet_requirements, runs24h: a.runs24h, failures24h: a.failures24h, costUsd24h: a.cost24h_usd,
    }));
    const x = (await this.db.query(`SELECT
        (SELECT max(started_at) FROM agent_runs) last_run,
        (SELECT value FROM system_settings WHERE key='emergency_pause') emergency_pause,
        (SELECT count(*)::int FROM owner_actions WHERE status IN ('open','in_progress')) owner_actions_open,
        (SELECT count(*)::int FROM orders WHERE NOT is_synthetic AND paid_at >= $1) orders_today,
        (SELECT count(*)::int FROM orders WHERE NOT is_synthetic AND paid_at >= $2 AND paid_at < $1) orders_yesterday`, [dayStart, yStart])).rows[0];
    const lastRun = x.last_run ? new Date(x.last_run) : null;
    const [catalogue, finToday, finYesterday, finMonth, trToday, trYesterday, trMonth, agentRuns] = await Promise.all([
      catalogueCounts(this.db),
      financeSummary(this.db, { from: dayStart, to: now }), financeSummary(this.db, { from: yStart, to: dayStart }), financeSummary(this.db, { from: monthStart, to: now }),
      trafficSummary(this.db, { from: dayStart, to: now }), trafficSummary(this.db, { from: yStart, to: dayStart }), trafficSummary(this.db, { from: monthStart, to: now }),
      agentSummary(this.db, { from: dayStart, to: now }),
    ]);
    return {
      contract: 'group-status/1',
      business: 'buysense',
      env: process.env.NODE_ENV ?? 'production',
      generatedAt: now.toISOString(),
      dayBoundary: 'UTC',
      health: { ok: true, workerLastRunAt: lastRun?.toISOString() ?? null, workerAlive: !!lastRun && now.getTime() - lastRun.getTime() < 2 * 3600_000, emergencyPause: x.emergency_pause === true, ownerActionsOpen: x.owner_actions_open },
      totals: {
        agents: list.length,
        ranLast24h: list.filter((a) => a.runs24h > 0).length,
        failing: list.filter((a) => a.failures24h > 0 || a.status === 'failed').length,
        neverRan: list.filter((a) => !a.lastRunAt).length,
        waitingDependency: list.filter((a) => a.status === 'waiting_dependency').length,
        runs24h: list.reduce((s, a) => s + a.runs24h, 0),
        failures24h: list.reduce((s, a) => s + a.failures24h, 0),
      },
      agents: list,
      kpis: {
        catalogue,
        today: { finance: finToday, traffic: trToday, paidOrders: x.orders_today, agentRuns },
        yesterday: { finance: finYesterday, traffic: trYesterday, paidOrders: x.orders_yesterday },
        monthToDate: { finance: finMonth, traffic: trMonth },
        note: 'traffic.affiliateClicks counts shopper clicks only (no bots, admin or referrer-less hits). Pending commissions are not revenue.',
      },
      tasks: await this.counts(),
    };
  }

  private async counts() {
    const r = (await this.db.query(`SELECT status, count(*)::int n FROM group_tasks GROUP BY 1`)).rows;
    const o = (await this.db.query(`SELECT count(*)::int n FROM group_tasks WHERE due_at < now() AND status IN ('assigned','accepted','in_progress')`)).rows[0];
    return { ...Object.fromEntries(r.map((x) => [x.status, x.n])), overdue: o.n };
  }

  @Get('tasks')
  async list(@Req() req: Request, @Query('status') status?: string, @Query('agent') agent?: string) {
    this.guard(req);
    const r = await this.db.query(`SELECT ${TASK_COLS} FROM group_tasks WHERE ($1::text IS NULL OR status=$1) AND ($2::text IS NULL OR agent=$2) ORDER BY updated_at DESC LIMIT 200`, [status ?? null, agent ?? null]);
    return { tasks: r.rows };
  }

  @Post('tasks') @HttpCode(200)
  async create(@Req() req: Request, @Body() b: Record<string, unknown> = {}) {
    this.guard(req);
    const id = clip(b.id, 64) ?? `gt_${randomUUID()}`;
    const existing = (await this.db.query(`SELECT ${TASK_COLS} FROM group_tasks WHERE id=$1`, [id])).rows[0];
    if (existing) return { created: false, task: existing };
    const agent = clip(b.agent, 80), title = clip(b.title, 200), instruction = clip(b.instruction, 4000);
    if (!agent || !title || !instruction) throw new BadRequestException('agent, title and instruction are required');
    if (b.dueAt != null && typeof b.dueAt !== 'string') throw new BadRequestException('dueAt must be an ISO date');
    const due = typeof b.dueAt === 'string' ? new Date(b.dueAt) : null;
    if (due && Number.isNaN(due.getTime())) throw new BadRequestException('dueAt must be an ISO date');
    const by = clip(b.createdBy, 80) ?? 'group_ceo';
    const history = [{ at: new Date().toISOString(), status: 'assigned', by }];
    const task = (await this.db.query(`INSERT INTO group_tasks (id, agent, title, instruction, kpi, due_at, created_by, history) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${TASK_COLS}`,
      [id, agent, title, instruction, clip(b.kpi, 500), due, by, JSON.stringify(history)])).rows[0];
    return { created: true, task };
  }

  @Post('tasks/:id') @HttpCode(200)
  async update(@Req() req: Request, @Param('id') id: string, @Body() b: Record<string, unknown> = {}) {
    this.guard(req);
    const t = (await this.db.query(`SELECT ${TASK_COLS} FROM group_tasks WHERE id=$1`, [id])).rows[0];
    if (!t) throw new NotFoundException('No such task');
    let next;
    try { next = applyUpdate(t, b); } catch (e) {
      if (e instanceof TaskError) throw e.status === 409 ? new ConflictException(e.message) : new BadRequestException(e.message);
      throw e;
    }
    const task = (await this.db.query(`UPDATE group_tasks SET status=$2, response=coalesce($3, response), outcome=coalesce($4, outcome), evidence=$5, history=$6, updated_at=now() WHERE id=$1 RETURNING ${TASK_COLS}`,
      [id, next.status, next.response, next.outcome, JSON.stringify(next.evidence), JSON.stringify(next.history)])).rows[0];
    return { task };
  }
}
