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
import { alignedEvery } from './aligned.mjs';
let pageViews = null; // set once the app is built; flushed at shutdown
import { bootstrapAdmin } from './bootstrap-admin.mjs';
import { refreshStatesFromEnv, runTick, tickNeeded } from '@gacp/worker';
import { readBuildInfo, deployRole } from './deploy-guard.mjs';

const env = process.env;
const port = Number(env.PORT ?? 3000);
process.env.BACKUP_MODE ??= 'external';
// Marks the site's own server-side page renders so they are not rate-limited as one visitor (see SiteThrottlerGuard).
process.env.INTERNAL_API_TOKEN ??= randomBytes(24).toString('hex');

// Listen at once: while startup runs (migrations, seed, Next.js), /health reports the phase and any error
// and other pages get a short 503, instead of nginx timing out with a 504 and no clue why.
let handler = null; let phase = 'starting'; let bootError = null;
// Copy guard (25 Dec): a copy built from another branch stays inert (see deploy-guard.mjs). Unknown branch = start as before.
const buildInfo = readBuildInfo(path.join(path.dirname(fileURLToPath(import.meta.url)), 'build-info.json'));
const deploy = deployRole(buildInfo, env, path.dirname(fileURLToPath(import.meta.url)));
if (deploy.warning) console.warn(deploy.warning);
const inertCopy = deploy.role === 'copy';
const scrub = (m) => String(m).replace(/postgres(ql)?:\/\/[^\s'"]+/gi, 'postgres://***').slice(0, 500);
const server = http.createServer((req, res) => {
  if (inertCopy) {
    res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
    return res.end('This copy of the site is switched off.');
  }
  if (handler) return handler(req, res);
  if ((req.url ?? '').startsWith('/health') || (req.url ?? '').startsWith('/api/health')) {
    res.writeHead(503, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({ status: bootError ? 'startup_retrying' : 'starting', phase, error: bootError }));
  }
  res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'retry-after': '30', 'cache-control': 'no-store' });
  res.end('<!doctype html><title>BuySense</title><h1>BuySense is starting up</h1><p>Please try again in a minute.</p>');
});
server.listen(port, '0.0.0.0', () => console.log(`[server] listening on ${port} (starting up)`));
if (inertCopy) {
  // Stop here: no internal listener, database pool, migrations, seed, agents or keep-awake.
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
  await new Promise(() => {});
}

// Server-side page renders call the API. On Hostinger the public listener is taken over by the host (Passenger-style),
// so 127.0.0.1:PORT is not reachable (14 Dec 2026: every product page 404'd with "fetch failed"). A second listener on a
// loopback port of our own serves the same app to those renders; if even that is unavailable, renders use the public URL.
const internal = http.createServer((req, res) => {
  if (handler) return handler(req, res);
  res.writeHead(503, { 'content-type': 'application/json' }); res.end('{"status":"starting"}');
});
if (!env.API_INTERNAL_URL) {
  // Never let this block startup: a host that intercepts listen() may never call back (fallback after 3 s).
  const addr = await new Promise((resolve) => {
    const t = setTimeout(() => { console.warn('[server] internal listener did not start in 3 s; using the public URL'); resolve(null); }, 3000);
    internal.once('error', (e) => { clearTimeout(t); console.warn(`[server] internal listener unavailable: ${e.message}`); resolve(null); });
    try { internal.listen(0, '127.0.0.1', () => { clearTimeout(t); resolve(internal.address()); }); }
    catch (e) { clearTimeout(t); console.warn(`[server] internal listener threw: ${e.message}`); resolve(null); }
  });
  process.env.API_INTERNAL_URL = addr && typeof addr === 'object' && addr.port
    ? `http://127.0.0.1:${addr.port}/api`
    : `${(env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '')}/api`;
}
console.log(`[server] page renders call the API at ${process.env.API_INTERNAL_URL}`);

const db = createPool();
async function boot() {
  if (env.MIGRATE_ON_START !== 'false') {
    phase = 'migrations'; console.log('[server] migrating'); await migrate(db);
    phase = 'seed';
    // Seed = idempotent reference data. On an existing database a failed seed (e.g. a row held by a previous instance's agent run)
    // must not keep the site down: retry briefly, then start with the data already there and try again on the next deploy.
    for (let i = 1; ; i++) {
      try { await seed(db); break; }
      catch (e) {
        const existing = Number((await db.query('SELECT count(*) n FROM agent_definitions').catch(() => ({ rows: [{ n: 0 }] }))).rows[0].n);
        if (i < 3) { console.warn(`[server] seed attempt ${i} failed (${scrub(e instanceof Error ? e.message : e)}); retrying in 5 s`); await new Promise((r) => setTimeout(r, 5000)); continue; }
        if (existing > 0) { console.warn('[server] seed skipped after 3 attempts; reference data already present'); break; }
        throw e;
      }
    }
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
  const built = await buildServer({ db, env, nextHandler: web.getRequestHandler() });
  const { app } = built; pageViews = built.pageViews;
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
// Self-tick (15 Dec 2026, "agents work 24x7"): the external cron stopped calling /internal/tick for hours, so the process
// also runs due agents itself every SELF_TICK_MINUTES (default 5). The tick lease makes this safe alongside the cron.
// SELF_TICK=false turns it off.
// 23 Dec: a tick with nothing due no longer touches the database (tickNeeded), so the Neon database can sleep between
// agent windows instead of staying awake all day on the free plan's 100 compute hours. Admin "run now" and schedule edits
// set globalThis.__gacpTickRequested so they still start within one self-tick. SELF_TICK_ALWAYS_DB=true restores the old way.
let selfTickBusy = false;
let lastTick = null;
const selfTickMs = Math.max(1, Number(env.SELF_TICK_MINUTES ?? 5)) * 60_000;
// 24 Dec: the self-tick runs on the clock grid (20 s after each 5-minute mark), so the quarter-hour agents all start in the
// same minute instead of up to 5 minutes late and spread out, and the database gets idle gaps to sleep in.
const selfTimer = env.SELF_TICK === 'false' ? null : alignedEvery(selfTickMs, 20_000, async () => {
  if (selfTickBusy) return;
  const now = new Date();
  const requested = globalThis.__gacpTickRequested === true;
  if (env.SELF_TICK_ALWAYS_DB !== 'true' && !tickNeeded(lastTick, now, { requested, dbUsedAt: globalThis.__gacpDbUsedAt })) return;
  selfTickBusy = true;
  globalThis.__gacpTickRequested = false;
  try {
    const r = await runTick(db, env, { budgetMs: Number(env.TICK_BUDGET_MS ?? 90_000), now });
    if (r.schedules) lastTick = { at: now.getTime(), doneAt: Date.now(), schedules: r.schedules, retryPending: r.retryPending, deferred: r.deferred.length };
    if (r.ran.length || r.skipped) console.log(`[self-tick] ran ${r.ran.length}, failed ${r.ran.filter((x) => !x.ok).length}, deferred ${r.deferred.length}${r.skipped ? `, skipped: ${r.skipped}` : ''}`);
  } catch (e) { console.error('[self-tick]', scrub(e instanceof Error ? e.message : e)); }
  finally { selfTickBusy = false; }
});
// Keep-awake (owner 16 Dec, agents 24x7): shared hosting puts an app to sleep when no request comes in, and a sleeping app
// runs no agents. Every KEEPALIVE_MINUTES (default 4) the app requests its own public health URL, which arrives through the
// host's front door like a visitor and keeps it awake. KEEPALIVE=false turns it off. Not counted as a visit (/api is skipped).
// 23 Dec: /api/ping answers without the database (/api/health runs SELECT 1, which kept Neon awake every 4 minutes).
const keepAliveUrl = `${(env.SITE_URL ?? '').replace(/\/$/, '')}/api/ping`;
const keepTimer = env.KEEPALIVE === 'false' || !/^https:\/\//.test(keepAliveUrl) ? null : setInterval(() => {
  fetch(keepAliveUrl, { headers: { 'user-agent': 'BuySense-keepalive' }, signal: AbortSignal.timeout(20_000) }).catch(() => undefined);
}, Math.max(1, Number(env.KEEPALIVE_MINUTES ?? 4)) * 60_000);
keepTimer?.unref?.();
const shutdown = () => { selfTimer?.stop(); pageViews?.stop(); if (keepTimer) clearInterval(keepTimer); internal.close(); server.close(async () => { await pageViews?.flush().catch(() => undefined); await db.end(); process.exit(0); }); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
