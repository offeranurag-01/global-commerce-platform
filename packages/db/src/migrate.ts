import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pg from 'pg';

const MIGRATIONS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrations');

/**
 * Applies pending *.sql migrations in filename order, each in its own transaction.
 * An advisory lock stops two processes (e.g. api + worker on restart) migrating at once.
 * Already-applied migrations are verified by checksum so edited history is detected.
 */
/**
 * Neon's pooled endpoint (host "...-pooler...") runs PgBouncer in transaction mode, where a session advisory lock
 * can stay behind on a server connection after we "unlock" on another one (15 Dec 2026: the site sat in
 * "migrations" because of that). Migrations therefore use the direct endpoint: DATABASE_URL_UNPOOLED, or the
 * pooled URL with "-pooler" removed.
 */
export function directDatabaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  if (env.DATABASE_URL_UNPOOLED) return env.DATABASE_URL_UNPOOLED;
  if (!env.DATABASE_URL) return null;
  try { const u = new URL(env.DATABASE_URL); if (!u.hostname.includes('-pooler.')) return null; u.hostname = u.hostname.replace('-pooler.', '.'); return u.toString(); } catch { return null; }
}

type MigrateClient = Pick<pg.PoolClient, 'query'> & { done(): Promise<void> };
async function migrationClient(pool: pg.Pool): Promise<MigrateClient> {
  const direct = directDatabaseUrl();
  if (direct) {
    const c = new pg.Client({ connectionString: direct, connectionTimeoutMillis: 20_000 });
    try { await c.connect(); return Object.assign(c, { done: () => c.end() }); }
    catch (e) { console.warn(`[migrate] direct connection failed (${(e as Error).message}); using the pool`); await c.end().catch(() => {}); }
  }
  const c = await pool.connect();
  return Object.assign(c, { done: async () => c.release() });
}

/** A lock left by a connection that sits idle (not migrating) for a minute is stale: end that connection. */
async function clearStaleLock(client: MigrateClient): Promise<number | null> {
  const r = await client.query(`SELECT l.pid FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
      WHERE l.locktype = 'advisory' AND l.objid = 727001 AND l.granted AND a.pid <> pg_backend_pid()
        AND a.state = 'idle' AND a.state_change < now() - interval '60 seconds'`).catch(() => ({ rows: [] as { pid: number }[] }));
  for (const { pid } of r.rows) {
    const t = await client.query('SELECT pg_terminate_backend($1) AS ok', [pid]).catch(() => ({ rows: [{ ok: false }] }));
    console.warn(`[migrate] stale migration lock held by idle backend ${pid}; terminated: ${t.rows[0]?.ok}`);
    if (t.rows[0]?.ok) return pid;
  }
  return null;
}

export async function migrate(pool: pg.Pool, dir = MIGRATIONS_DIR): Promise<string[]> {
  const client = await migrationClient(pool);
  const applied: string[] = [];
  try {
    // Migrations may legitimately wait for a lock or run longer than app queries.
    // Short lock waits, retried: a DDL statement waiting for a table lock makes every app query on that table
    // queue behind it, so it must never wait long (that took the site down). Blockers are logged.
    await client.query(`SET statement_timeout = 0; SET lock_timeout = '${Number(process.env.MIGRATE_LOCK_TIMEOUT_MS ?? 5000)}ms'`).catch(() => {});
    for (let i = 0; ; i++) {
      if ((await client.query('SELECT pg_try_advisory_lock(727001) AS ok')).rows[0].ok) break;
      if (i >= 60) throw new Error('another process holds the migration lock (waited 2 minutes)');
      if (i % 10 === 5) await clearStaleLock(client);
      await new Promise((r) => setTimeout(r, 2000));
    }
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
    const done = new Map<string, string>(
      (await client.query('SELECT name, checksum FROM schema_migrations')).rows.map((r) => [r.name, r.checksum]),
    );
    const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
    for (const f of files) {
      const sql = await readFile(path.join(dir, f), 'utf8');
      const sum = createHash('sha256').update(sql).digest('hex');
      if (done.has(f)) {
        if (done.get(f) !== sum) throw new Error(`migration ${f} was modified after being applied`);
        continue;
      }
      for (let attempt = 1; ; attempt++) {
        await client.query('BEGIN');
        try {
          await client.query(sql);
          await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [f, sum]);
          await client.query('COMMIT');
          applied.push(f);
          break;
        } catch (e) {
          await client.query('ROLLBACK');
          if ((e as { code?: string }).code === '55P03' && attempt < 12) {
            const who = await client.query(`SELECT pid, state, now() - xact_start AS age, left(query, 120) AS query FROM pg_stat_activity
              WHERE datname = current_database() AND pid <> pg_backend_pid() AND xact_start IS NOT NULL ORDER BY xact_start LIMIT 5`).catch(() => ({ rows: [] }));
            console.warn(`[migrate] ${f}: table busy (attempt ${attempt}); open transactions: ${JSON.stringify(who.rows)}`);
            await new Promise((r) => setTimeout(r, 5000));
            continue;
          }
          throw new Error(`migration ${f} failed: ${(e as Error).message}`);
        }
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(727001)').catch(() => {});
    await client.done().catch(() => {});
  }
  return applied;
}
