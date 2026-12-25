/** Daily vidIQ video -> Facebook video + Instagram Reel (owner decision 15 Dec). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMarketingFetchForTests } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool; let feed: unknown = []; let reelStatus = 'IN_PROGRESS';
const calls: { url: string; body: string }[] = [];
const env = { DATABASE_URL: DB, SITE_URL: 'https://buysense.test', SOCIAL_PRODUCT_POSTS: 'on', VIDEO_FEED_URL: 'https://feed.test/videos.json', META_PAGE_ID: 'pg1', META_PAGE_ACCESS_TOKEN: 'tok-long-secret', META_IG_USER_ID: 'ig1', SOCIAL_PUBLISHING_ENABLED: 'true' };
const run = (code: string) => processJob(db, env, { id: `v-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  await db.query('DELETE FROM social_posts'); // migrations queue the owner's real posts for fixed dates; once due, they would be published here too
  vi.stubGlobal('fetch', async (u: string) => String(u) === env.VIDEO_FEED_URL ? new Response(JSON.stringify(feed)) : new Response('', { status: 404 }));
  setMarketingFetchForTests((async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), body: init?.body ? String(init.body) : '' });
    const j = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
    if (String(url).includes('fields=status_code')) return j({ status_code: reelStatus });
    if (String(url).includes('fields=access_token')) return j({ access_token: 'page-token-xyz' });
    if (String(url).endsWith('/ig1/media')) return j({ id: 'cont1' });
    return j({ id: `pub${calls.length}` });
  }) as typeof fetch);
  await db.query(`UPDATE system_settings SET value='true'::jsonb WHERE key='social_auto_publish'`);
  // The every-3-days quote-tool page post is covered in growth-marketing tests; mark it recently shared so it stays out of this one.
  await db.query(`INSERT INTO social_posts (platform, content, disclosure_included, created_by, status, created_at) VALUES ${['/rfq/new','/rfq/analyse','/supplier','/business','/developers','/ai','/watch','/widgets'].map((p) => `('facebook', '{"page":"${p}","text":"x"}', false, 'A30', 'published', now() - interval '21 hours')`).join(',')}`);
  const p = (await db.query(`INSERT INTO products (slug, title, product_type, status, compliance) VALUES ('logo-mug','BuySense Logo Mug','physical','active','{}') RETURNING id`)).rows[0].id;
  await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, availability, source_merchant, source_product_id) VALUES ($1,'print_on_demand','US','USD',14.99,'active','in_stock','Printify','m1')`, [p]);
});
afterAll(async () => { vi.unstubAllGlobals(); setMarketingFetchForTests(null); await db?.end(); });

describe('daily product video', () => {
  it('turns a feed entry into FB video + IG reel posts once, ignoring bad entries', async () => {
    feed = [{ id: 'vid-2026-12-15', product_slug: 'logo-mug', video_url: 'https://videogen.vidiq.com/x/clip.mp4' },
      { id: 'bad-url', product_slug: 'logo-mug', video_url: 'http://insecure/clip.mp4' }, { id: 'no-product', product_slug: 'nope', video_url: 'https://v.test/a.mp4' }];
    const r = await run('A30');
    expect(r.videoPosts).toBe(2);
    const posts = (await db.query(`SELECT platform, status, content->>'videoUrl' v, content->>'text' t FROM social_posts WHERE content ? 'videoId' ORDER BY platform`)).rows;
    expect(posts.map((p) => [p.platform, p.status])).toEqual([['facebook', 'approved'], ['instagram', 'approved']]);
    expect(posts[0].t).toMatch(/Video made with AI/);
    expect((await run('A30')).videoPosts).toBe(0); // not duplicated
  });

  it('A33 posts the Facebook video now and publishes the Reel once Meta has processed it', async () => {
    const a = await run('A33');
    expect(a.skipped).toBe(1); // reel still processing (the regular A30 image post for this product is published too)
    expect(calls.some((c) => c.url.endsWith('/pg1/videos') && c.body.includes('file_url=https'))).toBe(true);
    expect(calls.some((c) => c.url.endsWith('/ig1/media') && c.body.includes('media_type=REELS'))).toBe(true);
    reelStatus = 'FINISHED';
    await run('A33');
    expect((await db.query(`SELECT count(*)::int n FROM social_posts WHERE content ? 'videoId' AND status='published'`)).rows[0].n).toBe(2);
    expect(calls.filter((c) => c.url.endsWith('/ig1/media')).length).toBe(1); // container created once
  });
});
