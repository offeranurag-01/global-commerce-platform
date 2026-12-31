// Single-process server used on Hostinger web hosting. Requires TEST_DATABASE_URL.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
const { createPool } = await import("@gacp/db");
import { randomBytes } from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
process.env.RATE_LIMIT_PER_MINUTE = '10000';
// The tick runs A30, which reads the live site's sitemap (up to 10 s a call) and the video feed (up to 15 s), against this test's
// 5 s. A closed local address and no feed keep the test off the internet and off the live site.
process.env.SITE_URL = 'http://127.0.0.1:9';
process.env.VIDEO_FEED_URL = 'off';
const SECRET = randomBytes(24).toString('hex');
const env = { ...process.env, CRON_SECRET: SECRET, BACKUP_MODE: 'external' };

const { migrate, seed } = await import('@gacp/db');
const { buildServer } = await import('../app.mjs');
const { bootstrapAdmin } = await import('../bootstrap-admin.mjs');
let db, app, api, shieldOf;

beforeAll(async () => {
  db = createPool(process.env.TEST_DATABASE_URL);
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  ({ app, api, shield: shieldOf } = await buildServer({ db, env, nextHandler: (req, res) => res.status(200).send('next') }));
});
afterAll(async () => { await api?.close(); await db?.end(); });

describe('single-process server', () => {
  it('serves the API under /api', async () => {
    const r = await request(app).get('/api/health').expect(200);
    expect(r.body.ok ?? r.body.status).toBeTruthy();
  });
  it('routes /go through the API redirect handler', async () => {
    await request(app).get('/go/00000000-0000-0000-0000-000000000000').expect(404);
  });
  it('hands every other path to the website', async () => {
    const r = await request(app).get('/categories').expect(200);
    expect(r.text).toBe('next');
  });
  it('counts browser page views by day, page and source without cookies; skips bots, assets and the API', async () => {
    const { pageViewCounter, sourceOf } = await import('../pageviews.mjs');
    expect(sourceOf(new URL('https://x/?utm_source=Facebook'), undefined, 'buysense.online')).toBe('facebook');
    expect(sourceOf(new URL('https://x/'), 'https://www.google.com/', 'buysense.online')).toBe('google');
    expect(sourceOf(new URL('https://x/'), 'https://buysense.online/p/a', 'buysense.online')).toBe('internal');
    expect(sourceOf(new URL('https://x/'), undefined, 'buysense.online')).toBe('direct');
    const express = (await import('express')).default;
    const pv = pageViewCounter(db, { flushMs: 3_600_000 }); const a = express(); a.use(pv.middleware); a.use((req, res) => res.send('ok'));
    const html = { accept: 'text/html', 'user-agent': 'Mozilla/5.0 Chrome/131' };
    await request(a).get('/p/kettle?utm_source=pinterest').set(html);
    await request(a).get('/p/kettle').set({ ...html, referer: 'https://www.google.com/' });
    await request(a).get('/p/kettle').set({ accept: 'text/html', 'user-agent': 'Googlebot/2.1' });
    await request(a).get('/p/kettle').set({ ...html, cookie: 'market=US; bs_team=1' }); // our own browser: not a visitor
    await request(a).get('/logo.png').set(html);
    await request(a).get('/api/health').set(html);
    await pv.flush(); pv.stop();
    const rows = (await db.query(`SELECT path, source, views FROM page_views_daily ORDER BY source`)).rows;
    expect(rows).toEqual([{ path: '/p/kettle', source: 'google', views: 1 }, { path: '/p/kettle', source: 'pinterest', views: 1 }]);
  });
  it('counts tagged visits by campaign and source (24 Dec 2026)', async () => {
    const { pageViewCounter, campaignOf } = await import('../pageviews.mjs');
    expect(campaignOf(new URL('https://x/?utm_campaign=C01-Beat<my>quotation'))).toBe('c01-beatmyquotation');
    expect(campaignOf(new URL('https://x/'))).toBeNull();
    const express = (await import('express')).default;
    const pv = pageViewCounter(db, { flushMs: 3_600_000 }); const a = express(); a.use(pv.middleware); a.use((req, res) => res.send('ok'));
    const html = { accept: 'text/html', 'user-agent': 'Mozilla/5.0 Chrome/131' };
    await request(a).get('/rfq/new?utm_source=instagram&utm_campaign=c01-beat-my-quotation').set(html);
    await request(a).get('/rfq/new?utm_source=instagram&utm_campaign=c01-beat-my-quotation').set(html);
    await request(a).get('/rfq/new?utm_source=facebook&utm_campaign=c01-beat-my-quotation').set(html);
    await request(a).get('/rfq/new?utm_campaign=c48-emergency-supplier').set({ accept: 'text/html', 'user-agent': 'Googlebot/2.1' });
    await pv.flush(); pv.stop();
    const rows = (await db.query(`SELECT campaign, source, path, views FROM page_views_campaign_daily ORDER BY source`)).rows;
    expect(rows).toEqual([{ campaign: 'c01-beat-my-quotation', source: 'facebook', path: '/rfq/new', views: 1 }, { campaign: 'c01-beat-my-quotation', source: 'instagram', path: '/rfq/new', views: 2 }]);
  });
  it('shield: security headers on pages, scanner probes 404 and block the source, others unaffected (S27)', async () => {
    const page = await request(app).get('/categories').set('X-Forwarded-For', '198.51.100.7').expect(200);
    expect(page.headers['x-content-type-options']).toBe('nosniff');
    expect(page.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(page.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    // Free widgets (owner 18 Dec 2026) may be framed by other websites; nothing else may.
    const embed = await request(app).get('/embed/quote').set('X-Forwarded-For', '198.51.100.7');
    expect(embed.headers['content-security-policy']).toContain('frame-ancestors *');
    expect((await request(app).get('/embedded').set('X-Forwarded-For', '198.51.100.7')).headers['content-security-policy']).toContain("frame-ancestors 'none'");
    const scanner = { 'X-Forwarded-For': '203.0.113.66', 'user-agent': 'zgrab/0.x' };
    for (const p of ['/.env', '/wp-login.php', '/.git/config', '/phpmyadmin/', '/vendor/phpunit/x']) await request(app).get(p).set(scanner).expect(404);
    await request(app).get('/categories').set(scanner).expect(403);            // blocked after 5 probes
    await request(app).get('/categories').set('X-Forwarded-For', '198.51.100.7').expect(200); // a shopper is not
    await request(app).get('/api/health').set(scanner).expect(200);            // health checks always answer
    await shieldOf.flush();
    const ev = (await db.query(`SELECT kind, count(*)::int n, max(ip_hash) h FROM security_events GROUP BY kind ORDER BY kind`)).rows;
    expect(ev.map((e) => [e.kind, e.n])).toEqual([['ip_blocked', 1], ['probe', 5]]);
    expect(ev[0].h).not.toContain('203.0.113');
  });
  it('shield: per-IP flood ceiling returns 429; private addresses are never limited', async () => {
    const { shield } = await import('../shield.mjs');
    const express = (await import('express')).default;
    const s = shield({ db, env: { SITE_RATE_LIMIT_PER_MINUTE: '30' } }); const a = express(); a.set('trust proxy', 1); a.use(s.middleware); a.use((req, res) => res.send('ok'));
    for (let i = 0; i < 30; i++) await request(a).get('/p/x').set('X-Forwarded-For', '192.0.2.10').expect(200);
    await request(a).get('/p/x').set('X-Forwarded-For', '192.0.2.10').expect(429);
    await request(a).get('/p/x').set('X-Forwarded-For', '192.0.2.11').expect(200);
    for (let i = 0; i < 40; i++) await request(a).get('/p/x').set('X-Forwarded-For', '10.0.0.5').expect(200);
    s.stop();
  });
  it('rejects tick calls without the cron secret', async () => {
    await request(app).post('/internal/tick').expect(401);
    await request(app).post('/internal/tick').set('x-cron-secret', 'wrong').expect(401);
  });
  it('runs due agents on an authorised tick', async () => {
    const r = await request(app).post('/internal/tick').set('x-cron-secret', SECRET).expect(200);
    expect(r.body.ran.length).toBeGreaterThan(0);
    const last = await db.query(`SELECT value FROM system_settings WHERE key='last_tick'`);
    expect(last.rows[0].value.ran).toBe(r.body.ran.length);
  });
  it('bootstraps the first admin once and never overwrites an existing one', async () => {
    expect(await bootstrapAdmin(db, { ADMIN_BOOTSTRAP_EMAIL: 'a@example.com', ADMIN_BOOTSTRAP_PASSWORD: 'short' })).toMatch(/refused/);
    expect(await bootstrapAdmin(db, { ADMIN_BOOTSTRAP_EMAIL: 'Owner@Example.com', ADMIN_BOOTSTRAP_PASSWORD: 'a long passphrase here' })).toBe('created admin owner@example.com');
    expect(await bootstrapAdmin(db, { ADMIN_BOOTSTRAP_EMAIL: 'other@example.com', ADMIN_BOOTSTRAP_PASSWORD: 'another long passphrase' })).toMatch(/already exists/);
    const login = await request(app).post('/api/auth/login').send({ email: 'owner@example.com', password: 'a long passphrase here' });
    expect(login.status).toBeLessThan(300);
  });
});
