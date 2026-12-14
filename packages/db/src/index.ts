import pg from 'pg';
export { migrate } from './migrate.js';
export { seed, syncAgents, slugify } from './seed.js';
export type { Pool, PoolClient } from 'pg';

export function createPool(url = process.env.DATABASE_URL): pg.Pool {
  if (!url) throw new Error('DATABASE_URL is not set');
  const e = process.env;
  // Waiting forever looks like a hung site; these turn a stuck lock or an exhausted pool into a logged error.
  const pool = new pg.Pool({ connectionString: url, max: Number(e.DB_POOL_MAX ?? 10), connectionTimeoutMillis: Number(e.DB_CONNECT_TIMEOUT_MS ?? 15_000) });
  const st = Number(e.DB_STATEMENT_TIMEOUT_MS ?? 120_000), lt = Number(e.DB_LOCK_TIMEOUT_MS ?? 30_000);
  pool.on('connect', (c) => { c.query(`SET statement_timeout = ${st}; SET lock_timeout = ${lt}; SET idle_in_transaction_session_timeout = 120000`).catch(() => {}); });
  pool.on('error', (err) => console.error('[db] idle client error', err.message));
  return pool;
}
export * from './metrics.js';
export * from './importer.js';
export * from './commissions.js';
export * from './mail.js';
export * from './cuelinks.js';
export * from './awin.js';
export * from './admitad.js';
