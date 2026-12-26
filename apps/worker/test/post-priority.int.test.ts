import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate } from '@gacp/db';
import { POST_PRIORITY_SQL } from '../src/handlers/marketing.js';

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
});
