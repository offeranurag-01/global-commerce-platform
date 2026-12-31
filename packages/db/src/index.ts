import pg from 'pg';
export { migrate } from './migrate.js';
export { seed, syncAgents, slugify } from './seed.js';
export type { Pool, PoolClient } from 'pg';

const NEVER_CONNECTED = /^(timeout exceeded when trying to connect|Connection terminated due to connection timeout)$/;
/** Runs it again once if it failed because no database connection could be made in time. Any other error is passed on. */
export async function retryConnect<T>(run: () => Promise<T>): Promise<T> {
  try { return await run(); }
  catch (e) {
    if (!NEVER_CONNECTED.test((e as Error)?.message ?? '')) throw e;
    console.warn('[db] no connection in time (the database may be waking up), trying once more');
    return run();
  }
}

export function createPool(url = process.env.DATABASE_URL): pg.Pool {
  if (!url) throw new Error('DATABASE_URL is not set');
  const e = process.env;
  // Waiting forever looks like a hung site; these turn a stuck lock or an exhausted pool into a logged error.
  const pool = new pg.Pool({ connectionString: url, max: Number(e.DB_POOL_MAX ?? 10), connectionTimeoutMillis: Number(e.DB_CONNECT_TIMEOUT_MS ?? 15_000), keepAlive: true });
  // Slow-query log (Runtime logs): shows whether time goes to waiting for a pool client or to the query itself.
  const slowMs = Number(e.DB_SLOW_MS ?? 2000);
  // The database sleeps when idle and can take longer than one connection timeout to wake (25 Dec: the first request after a
  // quiet spell answered 500 after 15.6 s, the next one worked). One more try, only when no connection was ever made, so the
  // statement never reached the database and nothing can be saved twice.
  const rawConnect = pool.connect.bind(pool) as (...a: unknown[]) => unknown;
  (pool as unknown as { connect: unknown }).connect = (...args: unknown[]) => (args.length ? rawConnect(...args) : retryConnect(() => rawConnect() as Promise<unknown>));
  const queryOnce = pool.query.bind(pool) as (...a: unknown[]) => Promise<unknown>;
  const rawQuery = (...a: unknown[]) => retryConnect(() => queryOnce(...a));
  (pool as unknown as { query: unknown }).query = async (...args: unknown[]) => {
    const t0 = Date.now(); const waiting = pool.waitingCount;
    // 23 Dec: the self-tick reads this to tell whether something else (a visitor, a form, Admin) used the database since
    // the last tick. If so, the database is awake anyway and queued tasks (run now, RFQ alerts) should run at once.
    (globalThis as { __gacpDbUsedAt?: number }).__gacpDbUsedAt = t0;
    try { return await rawQuery(...args); }
    finally {
      const ms = Date.now() - t0;
      if (ms > slowMs) {
        const text = typeof args[0] === 'string' ? args[0] : (args[0] as { text?: string })?.text ?? '';
        console.warn(`[db] slow ${ms} ms (pool total ${pool.totalCount}, idle ${pool.idleCount}, waiting before ${waiting}): ${text.replace(/\s+/g, ' ').slice(0, 160)}`);
      }
    }
  };
  const st = Number(e.DB_STATEMENT_TIMEOUT_MS ?? 120_000), lt = Number(e.DB_LOCK_TIMEOUT_MS ?? 30_000);
  pool.on('connect', (c) => { c.query(`SET statement_timeout = ${st}; SET lock_timeout = ${lt}; SET idle_in_transaction_session_timeout = 120000`).catch(() => {}); });
  pool.on('error', (err) => console.error('[db] idle client error', err.message));
  return pool;
}
export * from './metrics.js';
export * from './importer.js';
export * from './commissions.js';
export * from './mail.js';
export * from './email-html.js';
export * from './cuelinks.js';
export * from './awin.js';
export * from './admitad.js';
export * from './suppliers.js';
export * from './orders.js';
export * from './marketing.js';
export * from './gsc.js';
export * from './llm.js';
export * from './referrals.js';
export * from './affiliates.js';
export * from './security-events.js';
export * from './outreach.js';
export * from './supplier-shop.js';
export * from './supplier-catalog.js';
export * from './owner-outbox.js';
export * from './shipping-dry-run.js';
export * from './country-offers.js';
export * from './whatsapp.js';
export * from './agent-results.js';
export * from './opportunities.js';
export * from './site-needs.js';
export * from './open-tenders.js';
