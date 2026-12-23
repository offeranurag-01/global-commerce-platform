import { Worker } from 'node:worker_threads';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { AgentContext } from './context.js';
import { HEAVY_TASKS, type HeavyTask } from './heavy.js';

/** Memory ceiling for the crawl thread (MB of JS heap). The website keeps the rest. */
export const CRAWL_HEAP_MB = Number(process.env.CRAWL_HEAP_MB ?? 256);
/** Hard time limit for the crawl thread; it is stopped after this even if a page hangs. */
export const CRAWL_TIME_LIMIT_MS = Number(process.env.CRAWL_TIME_LIMIT_MS ?? 9 * 60_000);

function entryFile(): string | null {
  const f = fileURLToPath(new URL('./isolated-entry.js', import.meta.url));
  // Only the built .js can run in a thread (tests run the .ts sources, where the task runs inline instead).
  return f.endsWith('.js') && existsSync(f) && process.env.CRAWL_ISOLATION !== 'off' ? f : null;
}

/**
 * Runs a heavy task in its own thread with its own memory ceiling and time limit (23 Dec 2026). If a page or file is too
 * big, or a scan hangs, only that thread ends; the website and the emails already sent are unaffected. Hostinger counts
 * threads against the plan's process limit, so this is one short-lived thread, not a child process.
 */
export async function runIsolated(ctx: AgentContext, task: HeavyTask): Promise<Record<string, unknown>> {
  const file = entryFile();
  if (!file) return HEAVY_TASKS[task](ctx);
  return new Promise((resolve) => {
    let done = false;
    const finish = async (result: Record<string, unknown>, level?: 'warn', msg?: string) => {
      if (done) return; done = true; clearTimeout(timer);
      if (level && msg) await ctx.log(level, msg, result).catch(() => undefined);
      resolve(result);
    };
    const worker = new Worker(file, {
      workerData: { task, agentCode: ctx.agent.code, runId: ctx.runId, now: ctx.now.toISOString(), trigger: ctx.trigger ?? null },
      resourceLimits: { maxOldGenerationSizeMb: CRAWL_HEAP_MB, maxYoungGenerationSizeMb: 32 },
      env: process.env,
    });
    const timer = setTimeout(() => { void worker.terminate(); void finish({ isolated: true, stopped: 'time limit', limitMs: CRAWL_TIME_LIMIT_MS }, 'warn', `${task} stopped at its time limit`); }, CRAWL_TIME_LIMIT_MS);
    worker.on('message', (m: { ok: boolean; result?: Record<string, unknown>; error?: string }) =>
      void finish(m.ok ? { isolated: true, ...m.result } : { isolated: true, error: m.error }, m.ok ? undefined : 'warn', m.ok ? undefined : `${task} failed`));
    worker.on('error', (e) => void finish({ isolated: true, error: e.message, code: (e as { code?: string }).code ?? null }, 'warn', `${task} thread ended (the website kept running)`));
    worker.on('exit', (code) => void finish({ isolated: true, exitCode: code }, code ? 'warn' : undefined, code ? `${task} thread exited ${code}` : undefined));
  });
}
