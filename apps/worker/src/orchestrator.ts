import { Queue, Worker, type Job } from 'bullmq';
import type pg from 'pg';
import { AGENTS, flagsFromEnv, unmetRequirements, type AgentDefinition, type Flags } from '@gacp/core';
import { migrate, syncAgents } from '@gacp/db';
import { CronExpressionParser } from 'cron-parser';
import { HANDLERS } from './handlers/index.js';
import { makeContext } from './context.js';

export const QUEUE = 'agents';

export interface RunJobData { agentCode: string; trigger: 'schedule' | 'manual' | 'event' | 'retry' | 'launch' }

function redisConnection(url: string) {
  const u = new URL(url);
  return { host: u.hostname, port: Number(u.port || 6379), password: u.password || undefined, db: Number(u.pathname.slice(1) || 0), maxRetriesPerRequest: null };
}

async function satisfiedNotes(db: pg.Pool): Promise<Set<string>> {
  const r = await db.query(`SELECT value FROM system_settings WHERE key='satisfied_requirements'`);
  return new Set<string>((r.rows[0]?.value as string[] | undefined) ?? []);
}

function nextRun(cron: string, tz: string): Date | null {
  if (cron === 'event') return null;
  try { return CronExpressionParser.parse(cron, { tz, currentDate: new Date() }).next().toDate(); } catch { return null; }
}

/** Recomputes every agent's dependency state (S29.4: auto-activate when credentials appear). */
export async function refreshAgentStates(db: pg.Pool, env: Record<string, string | undefined>, flags: Flags) {
  const notes = await satisfiedNotes(db);
  const rows = (await db.query(`SELECT code, enabled, paused, state, schedule, timezone FROM agent_definitions`)).rows;
  const byCode = new Map(AGENTS.map((a) => [a.code, a]));
  for (const r of rows) {
    const def = byCode.get(r.code);
    if (!def) continue;
    const unmet = [...unmetRequirements(def, env, flags, notes)];
    if (!HANDLERS[r.code]) unmet.unshift('handler not implemented yet');
    let state: string;
    if (!r.enabled || !HANDLERS[r.code]) state = 'disabled';
    else if (r.paused) state = 'paused';
    else if (unmet.length) state = 'waiting_dependency';
    else if (r.state === 'running' || r.state === 'failed') state = r.state;
    else state = r.schedule === 'event' ? 'idle' : 'scheduled';
    await db.query(`UPDATE agent_definitions SET state=$2, unmet_requirements=$3, next_run_at=$4 WHERE code=$1`,
      [r.code, state, unmet, nextRun(r.schedule, r.timezone)]);
  }
}

/**
 * Registers one BullMQ job scheduler per agent, keyed by agent code. Upserting by a
 * stable id means restarts never duplicate schedules (S29.3); schedules come from
 * the DB so dashboard edits apply without code changes (S20.8).
 */
export async function registerSchedules(db: pg.Pool, queue: Queue) {
  const rows = (await db.query(`SELECT code, schedule, timezone, enabled FROM agent_definitions`)).rows;
  const wanted = new Set<string>();
  for (const r of rows) {
    const id = `agent:${r.code}`;
    if (!r.enabled || r.schedule === 'event' || !HANDLERS[r.code]) continue;
    wanted.add(id);
    await queue.upsertJobScheduler(id, { pattern: r.schedule, tz: r.timezone }, { name: r.code, data: { agentCode: r.code, trigger: 'schedule' } satisfies RunJobData, opts: { removeOnComplete: 1000, removeOnFail: 5000 } });
    await db.query(`INSERT INTO scheduled_jobs (key, agent_code, cron, timezone, enabled, registered_at) VALUES ($1,$2,$3,$4,true,now())
                    ON CONFLICT (key) DO UPDATE SET cron=EXCLUDED.cron, timezone=EXCLUDED.timezone, enabled=true, registered_at=now()`, [id, r.code, r.schedule, r.timezone]);
  }
  for (const s of await queue.getJobSchedulers(0, -1)) {
    if (s.key && !wanted.has(s.key)) {
      await queue.removeJobScheduler(s.key);
      await db.query(`UPDATE scheduled_jobs SET enabled=false WHERE key=$1`, [s.key]);
    }
  }
  return wanted.size;
}

export async function processJob(db: pg.Pool, env: Record<string, string | undefined>, job: Job<RunJobData>) {
  const { agentCode, trigger } = job.data;
  const def: AgentDefinition | undefined = AGENTS.find((a) => a.code === agentCode);
  const handler = HANDLERS[agentCode];
  if (!def || !handler) return { skipped: 'no handler' };
  const flags = flagsFromEnv(env);

  const row = (await db.query(`SELECT enabled, paused, state FROM agent_definitions WHERE code=$1`, [agentCode])).rows[0];
  const settings = Object.fromEntries((await db.query(`SELECT key, value FROM system_settings WHERE key IN ('emergency_pause','budget_paused_agents')`)).rows.map((r) => [r.key, r.value]));
  const skip = async (reason: string) => {
    await db.query(`INSERT INTO agent_runs (agent_code, job_id, trigger, status, finished_at, summary) VALUES ($1,$2,$3,'skipped',now(),$4)`, [agentCode, job.id, trigger, JSON.stringify({ reason })]);
    return { skipped: reason };
  };
  // Emergency pause (S21.4) stops everything except health monitoring, which keeps reporting.
  if (settings.emergency_pause === true && agentCode !== 'A52') return skip('emergency pause active');
  if (!row?.enabled) return skip('disabled');
  if (row.paused && trigger !== 'manual') return skip('paused');
  if (Array.isArray(settings.budget_paused_agents) && settings.budget_paused_agents.includes(agentCode)) return skip('budget limit reached');
  const unmet = unmetRequirements(def, env, flags, await satisfiedNotes(db));
  if (unmet.length) return skip(`waiting for: ${unmet.join('; ')}`);

  const run = await db.query(`INSERT INTO agent_runs (agent_code, job_id, trigger, attempt) VALUES ($1,$2,$3,$4) RETURNING id`, [agentCode, job.id, trigger, job.attemptsMade + 1]);
  const runId = run.rows[0].id as string;
  await db.query(`UPDATE agent_definitions SET state='running', last_run_at=now() WHERE code=$1`, [agentCode]);
  const ctx = { ...makeContext(db, def, runId, env, flags), trigger: String(trigger) };
  try {
    const summary = await handler(ctx);
    await db.query(`UPDATE agent_runs SET status='succeeded', finished_at=now(), summary=$2 WHERE id=$1`, [runId, JSON.stringify(summary)]);
    await db.query(`UPDATE agent_definitions SET state=CASE WHEN schedule='event' THEN 'idle' ELSE 'scheduled' END, last_success_at=now() WHERE code=$1`, [agentCode]);
    return summary;
  } catch (e) {
    const msg = (e as Error).message;
    await db.query(`UPDATE agent_runs SET status='failed', finished_at=now(), error=$2 WHERE id=$1`, [runId, msg]);
    const final = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    await db.query(`UPDATE agent_definitions SET state=$2 WHERE code=$1`, [agentCode, final ? 'failed' : 'scheduled']);
    await ctx.log('error', 'run failed', { error: msg, attempt: job.attemptsMade + 1, final });
    if (final)
      await ctx.ownerAction({ kind: 'risk', urgency: def.financial ? 'critical' : 'normal', title: `${def.name} (${agentCode}) failed after retries`, reason: msg.slice(0, 500), service: 'automation', recommendedResponse: 'Open Admin → Failed tasks to inspect and retry', dedupeKey: `agent-failed:${agentCode}:${new Date().toISOString().slice(0, 10)}` });
    throw e;
  }
}

export async function start(opts: { db: pg.Pool; env: Record<string, string | undefined> }) {
  const { db, env } = opts;
  const connection = redisConnection(env.REDIS_URL ?? 'redis://localhost:6379');
  // Launch sequence (S29): migrate → sync agents → states → schedules → workers.
  await migrate(db);
  await syncAgents(db);
  const flags = flagsFromEnv(env);
  await refreshAgentStates(db, env, flags);
  const retryOf = new Map(AGENTS.map((a) => [a.code, a.retry]));
  const queue = new Queue<RunJobData>(QUEUE, {
    connection,
    defaultJobOptions: { attempts: 3, backoff: { type: 'exponential', delay: 30_000 }, removeOnComplete: 1000, removeOnFail: 5000 },
  });
  const scheduled = await registerSchedules(db, queue);
  const worker = new Worker<RunJobData>(QUEUE, async (job) => {
    const r = retryOf.get(job.data.agentCode);
    if (r && job.opts.attempts !== r.attempts) await job.updateData(job.data); // attempts set at enqueue time
    return processJob(db, env, job);
  }, { connection, concurrency: Number(env.WORKER_CONCURRENCY ?? 4) });
  worker.on('failed', (job, err) => console.error(`[worker] ${job?.data.agentCode} failed: ${err.message}`));

  // Control loop: picks up dashboard changes (schedule edits, run-now requests, new credentials).
  const control = setInterval(async () => {
    try {
      await refreshAgentStates(db, env, flags);
      await registerSchedules(db, queue);
      const reqs = await db.query(`UPDATE agent_tasks SET status='running', attempts=attempts+1, updated_at=now()
        WHERE id IN (SELECT id FROM agent_tasks WHERE kind='run_now' AND status='queued' ORDER BY created_at LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING id, agent_code`);
      for (const r of reqs.rows) {
        const rp = retryOf.get(r.agent_code);
        await queue.add(r.agent_code, { agentCode: r.agent_code, trigger: 'manual' }, { attempts: rp?.attempts ?? 3, backoff: { type: 'exponential', delay: rp?.backoffMs ?? 30_000 } });
        await db.query(`UPDATE agent_tasks SET status='done', updated_at=now() WHERE id=$1`, [r.id]);
      }
    } catch (e) { console.error('[control]', (e as Error).message); }
  }, Number(env.CONTROL_INTERVAL_MS ?? 30_000));

  console.log(`[worker] started: ${Object.keys(HANDLERS).length} agents implemented, ${scheduled} schedules registered`);
  return {
    queue, worker,
    async stop() { clearInterval(control); await worker.close(); await queue.close(); },
  };
}
