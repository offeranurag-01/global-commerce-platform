import { parentPort, workerData } from 'node:worker_threads';
import { AGENTS, flagsFromEnv } from '@gacp/core';
import { createPool } from '@gacp/db';
import { makeContext } from './context.js';
import { HEAVY_TASKS, type HeavyTask } from './heavy.js';

// Thread entry for runIsolated(): its own small database pool, the same agent run id (logs and state stay on that run).
const { task, agentCode, runId, now, trigger } = workerData as { task: HeavyTask; agentCode: string; runId: string; now: string; trigger: string | null };
process.env.DB_POOL_MAX = process.env.CRAWL_DB_POOL_MAX ?? '3';
const db = createPool();
try {
  const def = AGENTS.find((a) => a.code === agentCode);
  if (!def) throw new Error(`unknown agent ${agentCode}`);
  const ctx = { ...makeContext(db, def, runId, process.env, flagsFromEnv(process.env)), now: new Date(now), trigger: trigger ?? undefined };
  const result = await HEAVY_TASKS[task](ctx);
  parentPort?.postMessage({ ok: true, result: JSON.parse(JSON.stringify(result)) });
} catch (e) {
  parentPort?.postMessage({ ok: false, error: (e as Error).message.slice(0, 300) });
} finally {
  await db.end().catch(() => undefined);
}
