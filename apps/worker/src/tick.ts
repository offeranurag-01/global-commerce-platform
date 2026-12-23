/**
 * Tick mode: runs agents from a periodic HTTP/cron call instead of an always-on
 * BullMQ worker. Used on hosting that forbids background processes (Hostinger
 * web/cloud plans). Same handlers, same checks (emergency pause, budget, dependencies),
 * same agent_runs records; the schedule source is still agent_definitions (S20.8).
 *
 * Guarantees:
 *  - Only one tick runs at a time (a lease row in system_settings, not a session advisory lock: Neon's pooled endpoint
 *    runs PgBouncer in transaction mode, where session locks can leak), so overlapping calls never double-run an agent.
 *  - An agent runs at most once per cron occurrence (compared with last_run_at), so missed ticks catch up once, not N times.
 *  - Failures retry on later ticks with exponential backoff up to the agent's attempt limit, then escalate (AC18).
 *  - Work stops starting new agents when the time budget is spent; the rest run on the next tick.
 */
import type pg from 'pg';
import { randomUUID } from 'node:crypto';
import { AGENTS, flagsFromEnv } from '@gacp/core';
import { CronExpressionParser } from 'cron-parser';
import { HANDLERS } from './handlers/index.js';
import { processJob, refreshAgentStates, type RunJobData } from './orchestrator.js';


export interface TickResult {
  gapMinutes?: number;
  /** Cron schedules read this tick (code -> schedule/timezone), so the self-tick can tell, without the database, when the next agent is due. */
  schedules?: { code: string; schedule: string; timezone: string }[];
  /** A failed agent is waiting for a retry, so the next tick must read the database. */
  retryPending?: boolean;
  skipped?: string;
  ran: { agent: string; trigger: string; ok: boolean; error?: string }[];
  deferred: string[];
  elapsedMs: number;
}

function prevOccurrence(cron: string, tz: string, now: Date): Date | null {
  try { return CronExpressionParser.parse(cron, { tz, currentDate: now }).prev().toDate(); } catch { return null; }
}

export async function runTick(db: pg.Pool, env: Record<string, string | undefined>, opts: { budgetMs?: number; now?: Date } = {}): Promise<TickResult> {
  const started = Date.now();
  const budget = opts.budgetMs ?? Number(env.TICK_BUDGET_MS ?? 90_000);
  const now = opts.now ?? new Date();
  const result: TickResult = { ran: [], deferred: [], elapsedMs: 0 };
  const holder = randomUUID();
  const leaseSeconds = Math.ceil(budget / 1000) + 300;
  try {
    const lease = await db.query(`INSERT INTO system_settings (key, value) VALUES ('tick_lease', jsonb_build_object('holder', $1::text, 'until', now() + make_interval(secs => $2)))
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now() WHERE (system_settings.value->>'until')::timestamptz < now() RETURNING key`, [holder, leaseSeconds]);
    if (!lease.rowCount) return { ...result, skipped: 'another tick is running' };
    try {
      const flags = flagsFromEnv(env);
      // Owner 16 Dec: agents must run 24x7. A gap of over 30 minutes since the last tick means the host put the app to sleep or
      // the server was down; record it so A60's daily email reports every gap (it can only be seen once ticks resume).
      const last = (await db.query(`SELECT value->>'at' AS last_at FROM system_settings WHERE key='last_tick'`)).rows[0]?.last_at;
      const gapMin = last ? Math.round((now.getTime() - new Date(last).getTime()) / 60_000) : 0;
      if (gapMin > 30) {
        await db.query(`INSERT INTO system_settings (key, value) VALUES ('tick_gaps', jsonb_build_array($1::jsonb))
            ON CONFLICT (key) DO UPDATE SET value = (SELECT coalesce(jsonb_agg(x), '[]'::jsonb) FROM (SELECT x FROM jsonb_array_elements(system_settings.value || jsonb_build_array($1::jsonb)) x OFFSET greatest(0, jsonb_array_length(system_settings.value) + 1 - 50)) t), updated_at = now()`,
          [JSON.stringify({ from: last, to: now.toISOString(), minutes: gapMin })]);
        result.gapMinutes = gapMin;
      }
      // 23 Dec: record this process's memory each tick, so after the next unexplained restart Admin → Settings shows how full
      // memory was just before it (agents run inside the website process; the host restarts the site when it runs out).
      if (typeof process !== 'undefined' && typeof process.memoryUsage === 'function') {
        const m = process.memoryUsage(); const mb = (n: number) => Math.round(n / 1_048_576);
        await db.query(`INSERT INTO system_settings (key, value) VALUES ('process_health', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
          [JSON.stringify({ at: now.toISOString(), rssMb: mb(m.rss), heapUsedMb: mb(m.heapUsed), heapTotalMb: mb(m.heapTotal), externalMb: mb(m.external), uptimeMin: Math.round(process.uptime() / 60) })]).catch(() => undefined);
      }
      // Runs cut off by a restart or redeploy (agents run inside the web process) would otherwise stay "running" forever and
      // block that agent's schedule. Ticks hold an advisory lock, so nothing legitimately runs longer than the tick budget.
      const stale = await db.query(`UPDATE agent_runs SET status='failed', finished_at=now(), error='interrupted: the server restarted or the run exceeded 15 minutes'
          WHERE status='running' AND started_at < now() - interval '15 minutes' RETURNING agent_code`);
      if (stale.rowCount) {
        await db.query(`UPDATE agent_definitions SET state='failed' WHERE state='running' AND code = ANY($1::text[])`, [stale.rows.map((r) => r.agent_code)]);
        await db.query(`UPDATE agent_tasks SET status='queued', updated_at=now() WHERE status='running' AND updated_at < now() - interval '15 minutes' AND attempts < 3`);
      }
      await refreshAgentStates(db, env, flags);
      const settings = Object.fromEntries((await db.query(`SELECT key, value FROM system_settings WHERE key='emergency_pause'`)).rows.map((r) => [r.key, r.value]));
      const emergency = settings.emergency_pause === true;
      const byCode = new Map(AGENTS.map((a) => [a.code, a]));
      const queue: { agent: string; trigger: RunJobData['trigger']; attemptsMade: number; taskId?: string }[] = [];

      // 1. Owner "run now" requests from the dashboard
      const reqs = await db.query(`UPDATE agent_tasks SET status='running', attempts=attempts+1, updated_at=now()
        WHERE id IN (SELECT id FROM agent_tasks WHERE kind='run_now' AND status='queued' ORDER BY created_at LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING id, agent_code`);
      for (const r of reqs.rows) queue.push({ agent: r.agent_code, trigger: 'manual', attemptsMade: 0, taskId: r.id });

      // 2. Scheduled agents whose latest cron occurrence has not run yet, and retries
      const rows = (await db.query(`
        SELECT d.code, d.schedule, d.timezone, d.state, d.last_run_at,
          (SELECT status FROM agent_runs r WHERE r.agent_code=d.code AND r.status IN ('succeeded','failed') ORDER BY started_at DESC LIMIT 1) AS last_status,
          (SELECT finished_at FROM agent_runs r WHERE r.agent_code=d.code AND r.status='failed' ORDER BY started_at DESC LIMIT 1) AS last_failed_at,
          (SELECT max(started_at) FROM agent_runs r WHERE r.agent_code=d.code AND r.status='succeeded') AS last_success_at
        FROM agent_definitions d WHERE d.schedule <> 'event' ORDER BY d.code`)).rows;
      for (const r of rows) {
        if (!HANDLERS[r.code] || !['scheduled', 'failed', 'idle'].includes(r.state)) continue;
        if (emergency && r.code !== 'A52') continue;
        const def = byCode.get(r.code);
        const prev = prevOccurrence(r.schedule, r.timezone, now);
        if (!prev || !def) continue;
        const lastRun: Date | null = r.last_run_at;
        if (!lastRun || lastRun < prev) { queue.push({ agent: r.code, trigger: 'schedule', attemptsMade: 0 }); continue; }
        // Retry: consecutive failures since the last success, below the attempt limit, after backoff
        if (r.last_status === 'failed') {
          const consecutive = (await db.query(`SELECT count(*)::int AS n FROM agent_runs WHERE agent_code=$1 AND status='failed' AND started_at > coalesce($2::timestamptz, '-infinity')`, [r.code, r.last_success_at])).rows[0].n as number;
          const wait = def.retry.backoffMs * 2 ** Math.max(0, consecutive - 1);
          if (consecutive < def.retry.attempts) result.retryPending = true;
          if (consecutive < def.retry.attempts && r.last_failed_at && now.getTime() - new Date(r.last_failed_at).getTime() >= wait)
            queue.push({ agent: r.code, trigger: 'retry', attemptsMade: consecutive });
        }
      }
      result.schedules = rows.map((r) => ({ code: r.code, schedule: r.schedule, timezone: r.timezone }));
      // Health first, then the rest in code order
      queue.sort((a, b) => (a.agent === 'A52' ? -1 : b.agent === 'A52' ? 1 : 0));

      for (const item of queue) {
        if (Date.now() - started > budget) { result.deferred.push(item.agent); if (item.taskId) await db.query(`UPDATE agent_tasks SET status='queued' WHERE id=$1`, [item.taskId]); continue; }
        const def = byCode.get(item.agent);
        const job = { id: `tick-${now.getTime()}-${item.agent}`, data: { agentCode: item.agent, trigger: item.trigger }, attemptsMade: item.attemptsMade, opts: { attempts: item.trigger === 'manual' ? 1 : def?.retry.attempts ?? 3 } };
        await new Promise((r) => setImmediate(r)); // let web requests in between agents (agents share the web process)
        try {
          await processJob(db, env, job as never);
          result.ran.push({ agent: item.agent, trigger: item.trigger, ok: true });
        } catch (e) {
          result.ran.push({ agent: item.agent, trigger: item.trigger, ok: false, error: (e as Error).message.slice(0, 300) });
        }
        if (item.taskId) await db.query(`UPDATE agent_tasks SET status='done', updated_at=now() WHERE id=$1`, [item.taskId]);
      }
      await db.query(`INSERT INTO system_settings (key, value) VALUES ('last_tick', $1::jsonb)
                      ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [JSON.stringify({ at: now.toISOString(), ran: result.ran.length, deferred: result.deferred.length })]);
    } finally {
      await db.query(`DELETE FROM system_settings WHERE key='tick_lease' AND value->>'holder' = $1`, [holder]).catch(() => undefined);
    }
  } finally {
    result.elapsedMs = Date.now() - started;
  }
  return result;
}

/** Recomputes agent readiness from the current env (called at server start so a redeploy shows new handlers and flags at once). */
export async function refreshStatesFromEnv(db: pg.Pool, env: Record<string, string | undefined>): Promise<void> {
  await refreshAgentStates(db, env, flagsFromEnv(env));
}

/**
 * 23 Dec (Neon free plan: 100 compute hours a month, and the database sleeps only after 5 idle minutes). The self-tick
 * runs every 5 minutes; reading the database each time kept it awake around the clock (about 6 compute hours a day,
 * on course to run out on 29 Dec and take the whole site down). This decides, without touching the database, whether a
 * tick has anything to do: an agent's cron occurrence since the last database tick, a retry waiting, work deferred, an
 * Admin "run now", any other database use since the last tick (a visitor or form woke it, so queued tasks run at once),
 * or an hour since the last full tick (stale-run clean-up, schedule edits). Agents still run on time.
 */
export function tickNeeded(last: { at: number; doneAt?: number; schedules?: TickResult['schedules']; retryPending?: boolean; deferred?: number } | null, now: Date, opts: { maxIdleMs?: number; requested?: boolean; dbUsedAt?: number } = {}): boolean {
  if (!last || !last.schedules?.length) return true;
  if (opts.requested || last.retryPending || (last.deferred ?? 0) > 0) return true;
  // Someone else used the database after the last tick finished: it is awake anyway, so run queued tasks now.
  if (opts.dbUsedAt && opts.dbUsedAt > (last.doneAt ?? last.at) + 1000) return true;
  if (now.getTime() - last.at >= (opts.maxIdleMs ?? 60 * 60_000)) return true;
  for (const s of last.schedules) {
    const prev = prevOccurrence(s.schedule, s.timezone || 'UTC', now);
    if (prev && prev.getTime() > last.at) return true;
  }
  return false;
}
