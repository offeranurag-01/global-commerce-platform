import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate } from '@gacp/db';
import { POST_PRIORITY_SQL, duePosts } from '../src/handlers/marketing.js';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db);
  await db.query('DELETE FROM social_posts');
});
afterAll(async () => { await db?.end(); });

describe('waiting social posts go out by priority, then oldest first', () => {
  it('reels, then the creator call, then launch posts, then the rest', async () => {
    const add = (title: string, content: Record<string, string>, mins: number) => db.query(
      `INSERT INTO social_posts (platform, content, disclosure_included, created_by, status, approved_at, scheduled_for)
       VALUES ('facebook', $1, true, 'test', 'approved', now() - make_interval(mins => $2), now() - make_interval(mins => $2))`,
      [JSON.stringify({ title, text: 'x', link: content.link ?? 'https://buysense.online/', ...content }), mins]);
    await add('routine old', { campaign: 'c48-emergency-supplier' }, 300);
    await add('no campaign', {}, 290);
    await add('creator', { campaign: 'creators-open-call' }, 30);
    await add('launch', { link: 'https://buysense.online/rfq/new?utm_source=facebook&utm_campaign=launch-100' }, 20);
    await add('reel late', { campaign: 'reel-powders' }, 10);
    await add('reel later', { campaign: 'reel-requirement' }, 5);
    // 26 Dec: plant gift posts go with the launch posts, ahead of routine business posts.
    await db.query(`INSERT INTO social_posts (platform, content, disclosure_included, created_by, status, approved_at, scheduled_for)
       VALUES ('facebook', $1, true, 'plant-gifts', 'approved', now() - interval '25 minutes', now() - interval '25 minutes')`,
      [JSON.stringify({ title: 'plant', text: 'x', link: 'https://buysense.online/our-products', campaign: 'plant-gifts' })]);
    const order = (await db.query(`SELECT content->>'title' t FROM social_posts WHERE status='approved' ORDER BY ${POST_PRIORITY_SQL}, approved_at`)).rows.map((r) => r.t);
    expect(order).toEqual(['reel late', 'reel later', 'creator', 'plant', 'launch', 'routine old', 'no campaign']);
  });

  it("other posts cannot use up the reels' places, and reels cannot exceed 3 in 24 hours", async () => {
    await db.query('DELETE FROM social_posts');
    const add = (title: string, campaign: string, status: string, hoursAgo: number, by = 'test') => db.query(
      `INSERT INTO social_posts (platform, content, disclosure_included, created_by, status, approved_at, scheduled_for, published_at)
       VALUES ('instagram', $1, true, $4, $2, now() - make_interval(hours => $3), now() - make_interval(hours => $3),
         CASE WHEN $2 = 'published' THEN now() - make_interval(hours => $3) END)`,
      [JSON.stringify({ title, text: 'x', link: 'https://buysense.online/', campaign }), status, hoursAgo, by]);
    const due = async () => (await duePosts(db, 'instagram', 6)).map((r) => (r.content as { title: string }).title);
    // 25 Dec 2026, 5 PM IST: 4 other posts and yesterday's 2 reels had filled the 6 places, and the reel waited until 7:15 PM.
    for (let i = 1; i <= 4; i++) await add(`other ${i}`, 'c48', 'published', i);
    await add('reel yesterday 1', 'creators-open-call', 'published', 22, 'service-reels');
    await add('reel yesterday 2', 'affiliate-reel', 'published', 20, 'service-reels');
    await add('waiting post', 'creators-open-call', 'approved', 3);
    await add('reel today', 'plant-gifts', 'approved', 0, 'service-reels');
    expect(await due()).toEqual(['reel today']);
    await db.query(`UPDATE social_posts SET status='published', published_at=now() WHERE content->>'title'='reel today'`);
    await add('reel extra', 'reel-requirement', 'approved', 0);
    expect(await due()).toEqual([]);
    await db.query(`UPDATE social_posts SET published_at = now() - interval '25 hours' WHERE content->>'title' IN ('other 4', 'reel yesterday 1')`);
    expect(await due()).toEqual(['reel extra', 'waiting post']);
    // A post without created_by or campaign is an ordinary post: it must neither get stuck nor count as a reel.
    await db.query(`UPDATE social_posts SET created_by=NULL, content = content - 'campaign' WHERE content->>'title'='waiting post'`);
    expect(await due()).toEqual(['reel extra', 'waiting post']);
  });
});
