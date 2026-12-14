/**
 * Entry file for Hostinger "Web App" (Node.js) hosting. See HOSTING_HOSTINGER.md.
 * Launch sequence (S29): migrate → seed reference data (idempotent) → API → website → listen.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import next from 'next';
import { createPool, migrate, seed } from '@gacp/db';
import { buildServer } from './app.mjs';
import { bootstrapAdmin } from './bootstrap-admin.mjs';
import { refreshStatesFromEnv } from '@gacp/worker';

const env = process.env;
const port = Number(env.PORT ?? 3000);
process.env.BACKUP_MODE ??= 'external';
// Server-side pages fetch the API in the same process.
process.env.API_INTERNAL_URL ??= `http://127.0.0.1:${port}/api`;

const db = createPool();
if (env.MIGRATE_ON_START !== 'false') {
  await migrate(db);
  await seed(db);
}
console.log(`[server] admin bootstrap: ${await bootstrapAdmin(db, env)}`);
// Agent readiness reflects this deploy's handlers and env vars immediately, not only after the next tick.
try { await refreshStatesFromEnv(db, env); console.log('[server] agent states refreshed'); }
catch (e) { console.error('[server] agent state refresh failed', e instanceof Error ? e.message : e); }
const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../web');
const web = next({ dev: false, dir: webDir });
await web.prepare();
const { app } = await buildServer({ db, env, nextHandler: web.getRequestHandler() });
const server = app.listen(port, '0.0.0.0', () => console.log(`[server] BuySense listening on ${port}`));

const shutdown = () => server.close(async () => { await db.end(); process.exit(0); });
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
