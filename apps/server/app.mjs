/**
 * Builds the single-process app used on shared hosting:
 *   /api/*          → NestJS API (same code as the VPS api container)
 *   /go/:offerId    → NestJS affiliate redirect
 *   POST /internal/tick → runs due agents (called by a cron job; needs CRON_SECRET)
 *   everything else → Next.js storefront and admin
 */
import express from 'express';
import { timingSafeEqual } from 'node:crypto';
import { createApp as createApi } from '@gacp/api/app';
import { runTick } from '@gacp/worker';
import { pageViewCounter } from './pageviews.mjs';
import { shield } from './shield.mjs';

function secretOk(given, expected) {
  if (!expected || expected.length < 24 || typeof given !== 'string') return false;
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function buildServer({ db, env = process.env, nextHandler = null }) {
  const api = await createApi();
  await api.init();
  const apiExpress = api.getHttpAdapter().getInstance();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  // Security headers, scanner-probe blocking and a per-IP flood ceiling for every path (shield.mjs).
  const guard = shield({ db, env });
  app.use(guard.middleware);

  app.post('/internal/tick', async (req, res) => {
    if (!secretOk(req.get('x-cron-secret'), env.CRON_SECRET)) return res.status(401).json({ error: 'unauthorised' });
    try {
      const result = await runTick(db, env, { budgetMs: Number(env.TICK_BUDGET_MS ?? 90_000) });
      res.json(result);
    } catch (e) {
      console.error('[tick]', e);
      res.status(500).json({ error: e.message });
    }
  });

  const pv = pageViewCounter(db, { host: new URL(env.SITE_URL ?? 'https://buysense.online').hostname.replace(/^www\./, '') });
  app.use(pv.middleware);
  app.use('/api', apiExpress);
  app.use('/go', (req, res, next) => { req.url = '/go' + req.url; apiExpress(req, res, next); });
  if (nextHandler) app.all('/{*splat}', (req, res) => nextHandler(req, res));
  return { app, api, pageViews: pv, shield: guard };
}
