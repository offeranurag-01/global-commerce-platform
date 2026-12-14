import pg from 'pg';
export { migrate } from './migrate.js';
export { seed, syncAgents, slugify } from './seed.js';
export type { Pool, PoolClient } from 'pg';

export function createPool(url = process.env.DATABASE_URL): pg.Pool {
  if (!url) throw new Error('DATABASE_URL is not set');
  return new pg.Pool({ connectionString: url, max: Number(process.env.DB_POOL_MAX ?? 10) });
}
export * from './metrics.js';
export * from './importer.js';
export * from './commissions.js';
export * from './mail.js';
export * from './cuelinks.js';
export * from './awin.js';
export * from './admitad.js';
