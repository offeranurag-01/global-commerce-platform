/** A24 / A28 Search Console with a stubbed Google API and a throwaway RSA key. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import pg from 'pg';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { migrate, seed, gscConfig } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const keyJson = JSON.stringify({ type: 'service_account', client_email: 'robot@buysense.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const DB = process.env.TEST_DATABASE_URL!;
const env: Record<string, string> = { DATABASE_URL: DB, SITE_URL: 'https://buysense.online', GOOGLE_SEARCH_CONSOLE_CREDENTIALS: Buffer.from(keyJson).toString('base64') };
let db: pg.Pool; const puts: string[] = []; let sitemaps: any[] = []; let denied = false;
const run = (code: string, e = env) => processJob(db, e, { id: `t-${Date.now()}-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  vi.stubGlobal('fetch', async (input: URL | string, init?: RequestInit) => {
    const u = new URL(String(input));
    const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s });
    if (u.hostname === 'oauth2.googleapis.com') {
      const jwt = new URLSearchParams(String(init?.body)).get('assertion')!;
      const [h, p, sig] = jwt.split('.');
      const ok = createVerify('RSA-SHA256').update(`${h}.${p}`).verify(publicKey, Buffer.from(sig!, 'base64url'));
      const claims = JSON.parse(Buffer.from(p!, 'base64url').toString());
      return ok && claims.scope === 'https://www.googleapis.com/auth/webmasters' ? json({ access_token: 'gtok', expires_in: 3600 }) : json({ error: 'invalid_grant' }, 400);
    }
    expect((init?.headers as any).Authorization).toBe('Bearer gtok');
    expect(u.pathname).toContain('/sites/sc-domain%3Abuysense.online');
    if (denied) return json({ error: { code: 403, message: "User does not have sufficient permission for site 'sc-domain:buysense.online'." } }, 403);
    if (u.pathname.endsWith('/searchAnalytics/query')) {
      const b = JSON.parse(String(init?.body));
      if (b.dimensions[0] === 'date') return json({ rows: [{ keys: ['2026-12-13'], clicks: 2, impressions: 40, ctr: 0.05, position: 14.2 }, { keys: ['2026-12-14'], clicks: 1, impressions: 60, ctr: 0.0167, position: 11 }] });
      return json({ rows: [
        { keys: ['garden hose', 'https://buysense.online/p/a'], clicks: 0, impressions: 50, ctr: 0, position: 12 },
        { keys: ['garden hose', 'https://buysense.online/p/b'], clicks: 0, impressions: 10, ctr: 0, position: 18 },
        { keys: ['buysense', 'https://buysense.online/'], clicks: 3, impressions: 30, ctr: 0.1, position: 1.2 },
        { keys: ['steel mug', 'https://buysense.online/p/m'], clicks: 0, impressions: 25, ctr: 0, position: 4 }] });
    }
    if (u.pathname.endsWith('/sitemaps') && (!init?.method || init.method === 'GET')) return json({ sitemap: sitemaps });
    if (init?.method === 'PUT') { puts.push(decodeURIComponent(u.pathname.split('/sitemaps/')[1]!)); return new Response(null, { status: 204 }); }
    return json({}, 404);
  });
});
afterAll(async () => { vi.unstubAllGlobals(); await db?.end(); });

describe('Search Console agents', () => {
  it('config accepts raw or base64 JSON and rejects junk', () => {
    expect(gscConfig({ GOOGLE_SEARCH_CONSOLE_CREDENTIALS: keyJson })?.email).toBe('robot@buysense.iam.gserviceaccount.com');
    expect(gscConfig(env)?.site).toBe('sc-domain:buysense.online');
    expect(gscConfig({ GOOGLE_SEARCH_CONSOLE_CREDENTIALS: 'not json' })).toBeNull();
  });

  it('A28 stores daily performance and submits a missing sitemap', async () => {
    await run('A28');
    const rows = (await db.query(`SELECT day::text, clicks, impressions FROM search_performance_daily ORDER BY day`)).rows;
    expect(rows).toEqual([{ day: '2026-12-13', clicks: 2, impressions: 40 }, { day: '2026-12-14', clicks: 1, impressions: 60 }]);
    expect(puts).toEqual(['https://buysense.online/sitemap.xml']);
    sitemaps = [{ path: 'https://buysense.online/sitemap.xml', lastDownloaded: new Date().toISOString(), errors: '2', contents: [{ type: 'web', submitted: '120', indexed: '3' }] }];
    await run('A28');
    expect(puts).toHaveLength(1);
    expect((await db.query(`SELECT count(*)::int n FROM owner_actions WHERE title LIKE 'Sitemap has 2 error%'`)).rows[0].n).toBe(1);
  });

  it('A24 finds page-two and low-CTR queries and records the best page', async () => {
    await run('A24');
    const q = Object.fromEntries((await db.query(`SELECT query, top_page, impressions, opportunity FROM search_queries`)).rows.map((r) => [r.query, r]));
    expect(q['garden hose']).toMatchObject({ top_page: 'https://buysense.online/p/a', impressions: 60, opportunity: 'page_two' });
    expect(q['steel mug'].opportunity).toBe('low_ctr');
    expect(q['buysense'].opportunity).toBeNull();
  });
  it('without Search Console access, A24 and A28 wait with one owner action instead of failing', async () => {
    denied = true;
    try {
      const a = await run('A28'); const b = await run('A24');
      expect(a.waiting).toMatch(/not granted/); expect(b.waiting).toMatch(/not granted/);
      const acts = (await db.query(`SELECT recommended_response FROM owner_actions WHERE title LIKE 'Search Console: add the BuySense service account%'`)).rows;
      expect(acts).toHaveLength(1);
      expect(acts[0].recommended_response).toContain('robot@buysense.iam.gserviceaccount.com');
      expect((await db.query(`SELECT count(*)::int n FROM agent_runs WHERE agent_code IN ('A24','A28') AND status='failed'`)).rows[0].n).toBe(0);
    } finally { denied = false; }
  });
});
