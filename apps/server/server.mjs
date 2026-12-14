/**
 * Entry file for Hostinger "Web App" (Node.js) hosting. See HOSTING_HOSTINGER.md.
 * Launch sequence (S29): listen (503 + /health phase) → migrate → seed reference data (idempotent) → API → website → ready.
 */
import http from 'node:http';
import { randomBytes } from 'node:crypto';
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
// Marks the site's own server-side page renders so they are not rate-limited as one visitor (see SiteThrottlerGuard).
process.env.INTERNAL_API_TOKEN ??= randomBytes(24).toString('hex');

// Listen at once: while startup runs (migrations, seed, Next.js), /health reports the phase and any error
// and other pages get a short 503, instead of nginx timing out with a 504 and no clue why.
let handler = null; let phase = 'starting'; let bootError = null;
const scrub = (m) => String(m).replace(/postgres(ql)?:\/\/[^\s'"]+/gi, 'postgres://***').slice(0, 500);
const server = http.createServer((req, res) => {
  if (handler) return handler(req, res);
  if ((req.url ?? '').startsWith('/health') || (req.url ?? '').startsWith('/api/health')) {
    res.writeHead(503, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({ status: bootError ? 'startup_retrying' : 'starting', phase, error: bootError }));
  }
  res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'retry-after': '30', 'cache-control': 'no-store' });
  res.end('<!doctype html><title>BuySense</title><h1>BuySense is starting up</h1><p>Please try again in a minute.</p>');
});
server.listen(port, '0.0.0.0', () => console.log(`[server] listening on ${port} (starting up)`));

const db = createPool();
async function boot() {
  if (env.MIGRATE_ON_START !== 'false') {
    phase = 'migrations'; console.log('[server] migrating'); await migrate(db);
    phase = 'seed'; await seed(db);
  }
  phase = 'admin bootstrap';
  console.log(`[server] admin bootstrap: ${await bootstrapAdmin(db, env)}`);
  // Agent readiness reflects this deploy's handlers and env vars immediately, not only after the next tick.
  phase = 'agent states';
  try { await refreshStatesFromEnv(db, env); console.log('[server] agent states refreshed'); }
  catch (e) { console.error('[server] agent state refresh failed', e instanceof Error ? e.message : e); }
  phase = 'website';
  const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../web');
  const web = next({ dev: false, dir: webDir });
  await web.prepare();
  const { app } = await buildServer({ db, env, nextHandler: web.getRequestHandler() });
  handler = app; phase = 'ready'; bootError = null;
  console.log(`[server] BuySense ready on ${port}`);
}
for (let attempt = 1; !handler; attempt++) {
  try { await boot(); }
  catch (e) {
    bootError = `${phase}: ${scrub(e instanceof Error ? e.message : e)}`;
    console.error(`[server] startup failed (attempt ${attempt}) at ${bootError}; retrying in 30 s`);
    await new Promise((r) => setTimeout(r, 30_000));
  }
}
const shutdown = () => server.close(async () => { await db.end(); process.exit(0); });
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
