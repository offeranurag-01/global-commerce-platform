// Owner 29 Dec 2026: affiliate recruiting posts on our own Facebook and Instagram pages (migration 0127, D21).
import { existsSync } from 'node:fs';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMarketingFetchForTests } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;
const calls: { url: string; body: URLSearchParams }[] = [];
const env = { DATABASE_URL: DB, SITE_URL: 'https://buysense.online', META_PAGE_ID: 'pg1', META_PAGE_ACCESS_TOKEN: 'tok-long-secret', META_IG_USER_ID: 'ig1', SOCIAL_PUBLISHING_ENABLED: 'true' };

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setMarketingFetchForTests((async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), body: new URLSearchParams(String(init?.body ?? '')) });
    const j = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
    if (String(url).includes('fields=status_code')) return j({ status_code: 'FINISHED' });
    if (String(url).includes('fields=access_token')) return j({ access_token: 'page-token-xyz' });
    return j({ id: `id${calls.length}` });
  }) as typeof fetch);
});
afterAll(async () => { setMarketingFetchForTests(null); await db?.end(); });

describe('affiliate recruiting posts', () => {
  it('queues four posts on both platforms, none on 1 January, with no rate or maker name', async () => {
    const rows = (await db.query(`SELECT platform, status, to_char(scheduled_for AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') ist, content
      FROM social_posts WHERE created_by='affiliate-recruit' ORDER BY scheduled_for, platform`)).rows;
    expect(rows.filter((r) => r.platform === 'facebook').map((r) => r.ist)).toEqual(['2026-12-31 13:30', '2027-01-02 19:15', '2027-01-03 13:30', '2027-01-05 13:30']);
    expect(rows).toHaveLength(8);
    for (const { platform, status, content } of rows) {
      expect(status).toBe('approved');
      expect(content.link).toBe(`https://buysense.online/affiliates?utm_source=${platform}&utm_medium=social&utm_campaign=affiliate-recruit`);
      expect(existsSync(new URL(`../../web/public/${String(content.imageUrl).replace('https://buysense.online/', '')}`, import.meta.url)), content.imageUrl).toBe(true);
      expect(content.text).not.toMatch(/\d\s?%|₹|petite|nutridry|qikink|amazon/i);
      expect(content.text).toMatch(/earn only/);
    }
  });

  it('A33 sends a due one as a Facebook link post and an Instagram photo', async () => {
    await db.query(`UPDATE social_posts SET status='cancelled' WHERE created_by <> 'affiliate-recruit' OR content->>'imageUrl' NOT LIKE '%affiliate-01%'`);
    await db.query(`UPDATE social_posts SET scheduled_for=now() - interval '1 minute', approved_at=now() WHERE status='approved'`);
    const r = await processJob(db, env, { id: 'r-aff', data: { agentCode: 'A33', trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as any;
    expect(r.published).toBe(2);
    expect(calls.find((c) => c.url.endsWith('/pg1/feed'))?.body.get('link')).toContain('utm_campaign=affiliate-recruit');
    const ig = calls.find((c) => c.url.endsWith('/ig1/media'));
    expect(ig?.body.get('image_url')).toBe('https://buysense.online/ads/affiliate-01-where-did-you-get-it.jpg');
    expect(ig?.body.get('caption')).toContain('Link: buysense.online/affiliates?utm_source=instagram');
  });
});
