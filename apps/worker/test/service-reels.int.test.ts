// Owner 24 Dec 2026: two service reels a day on Facebook and Instagram (migration 0105 onwards), beside the photo posts (S17.4).
import { existsSync } from 'node:fs';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMarketingFetchForTests } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';
import { IS_REEL_SQL } from '../src/handlers/marketing.js';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;
const calls: { url: string; body: URLSearchParams }[] = [];
const env = { DATABASE_URL: DB, SITE_URL: 'https://buysense.online', META_PAGE_ID: 'pg1', META_PAGE_ACCESS_TOKEN: 'tok-long-secret', META_IG_USER_ID: 'ig1', SOCIAL_PUBLISHING_ENABLED: 'true' };
const run = () => processJob(db, env, { id: `r-${Math.random()}`, data: { agentCode: 'A33', trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;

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

describe('service reels', () => {
  it('queues every reel on both platforms, with its video in the site and no commission rate', async () => {
    const rows = (await db.query(`SELECT platform, status, approved_at = scheduled_for same, to_char(scheduled_for AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') ist, content
      FROM social_posts WHERE created_by='service-reels' ORDER BY scheduled_for, platform`)).rows;
    expect(rows.slice(0, 4).map((r) => `${r.platform} ${r.ist}`)).toEqual(['facebook 2026-12-24 19:00', 'instagram 2026-12-24 19:00', 'facebook 2026-12-24 21:00', 'instagram 2026-12-24 21:00']);
    // 25 Dec to 7 Jan: two different services a day, 5 PM and 9 PM.
    const fb = rows.filter((r) => r.platform === 'facebook' && r.ist >= '2026-12-25');
    expect(fb.map((r) => r.ist)).toEqual([...[25, 26, 27, 28, 29, 30, 31].map((d) => `2026-12-${d}`), ...[1, 2, 3, 4, 5, 6, 7].map((d) => `2027-01-0${d}`)].flatMap((d) => [`${d} 17:00`, `${d} 21:00`]));
    expect(new Set(fb.map((r) => r.content.videoUrl)).size).toBe(28);
    expect(new Set(fb.map((r) => r.content.campaign)).size).toBe(28);
    for (const r of rows) {
      expect(r.status).toBe('approved'); expect(r.same).toBe(true);
      expect(r.content.link).toBe(`https://buysense.online${r.content.page}?utm_source=${r.platform}&utm_medium=social&utm_campaign=${r.content.campaign}`);
      const file = String(r.content.videoUrl).replace('https://buysense.online/', '');
      expect(existsSync(new URL(`../../web/public/${file}`, import.meta.url)), file).toBe(true);
      expect(r.content.text.length).toBeLessThan(2200);
      expect(r.content.text).not.toMatch(/\d\s?%|petite|ownmy\.shop|nutridry/i);
    }
  });

  it('counts all 30 reels on both platforms as reels, whatever their campaign name', async () => {
    const plain = (await db.query(`SELECT count(*)::int n FROM social_posts WHERE created_by='service-reels' AND content->>'campaign' NOT LIKE 'reel-%'`)).rows[0].n;
    expect(plain).toBe(30);
    expect((await db.query(`SELECT count(*)::int n FROM social_posts WHERE created_by='service-reels' AND ${IS_REEL_SQL}`)).rows[0].n).toBe(60);
  });

  it('the 27 Dec last call carries the creator terms in force since 25 Dec (0115)', async () => {
    const rows = (await db.query(`SELECT content FROM social_posts WHERE created_by='service-reels' AND to_char(scheduled_for AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')='2026-12-27 17:00'`)).rows;
    expect(rows).toHaveLength(2);
    for (const { content } of rows) {
      expect(content.videoUrl).toBe('https://buysense.online/reels/2026-12-27-lastcall-v2.mp4');
      expect(content.text).toContain('₹250 to ₹500'); expect(content.text).toContain('1,000 to 10,000'); expect(content.text).not.toMatch(/5,000/);
      expect(content.imageUrl).toBeUndefined();
    }
  });

  it('0124 adds the purchasing assistant line to one waiting Facebook post a day, before the hashtags, and nothing else', async () => {
    const fb = (await db.query(`SELECT content->>'campaign' c, content->>'text' t FROM social_posts WHERE platform='facebook' AND content->>'text' LIKE '%utm_campaign=assistant-fb%' ORDER BY scheduled_for`)).rows;
    expect(fb.map((r) => r.c)).toEqual(['reel-digital', 'jan-requirements', 'c19-find-my-manufacturer', 'reel-service-providers', 'c16-name-your-price', 'c48-emergency-supplier']);
    for (const r of fb) { expect(r.t).toMatch(/assistant-fb\n\n#[^\n]+$/); expect(r.t.match(/assistant-fb/g)).toHaveLength(1); }
    expect((await db.query(`SELECT count(*)::int n FROM social_posts WHERE platform<>'facebook' AND content->>'text' LIKE '%assistant-fb%'`)).rows[0].n).toBe(0);
  });

  it('A33 sends a due reel as a Facebook video and an Instagram Reel', async () => {
    await db.query(`UPDATE social_posts SET status='cancelled' WHERE created_by <> 'service-reels' OR content->>'videoUrl' NOT LIKE '%2026-12-24-creators%'`);
    await db.query(`UPDATE social_posts SET scheduled_for=now() - interval '1 minute', approved_at=now() WHERE status='approved'`);
    const r = await run();
    expect(r.published).toBe(2);
    const fb = calls.find((c) => c.url.endsWith('/pg1/videos')), ig = calls.find((c) => c.url.endsWith('/ig1/media'));
    expect(fb?.body.get('file_url')).toBe('https://buysense.online/reels/2026-12-24-creators-1-january.mp4');
    expect(ig?.body.get('media_type')).toBe('REELS');
    expect(ig?.body.get('caption')).toContain('28 December');
    expect(ig?.body.get('caption')).toContain('Link in bio');
    expect(fb?.body.get('description')).toMatch(/\nhttps:\/\/buysense\.online\/.*utm_source=facebook/);
  });
});
