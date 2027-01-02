/** 1 Jan 2027 launch post (owner approved 24 Dec): queued for A33, never published before its time. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;
beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
});
afterAll(async () => { await db?.end(); });

describe('launch post', () => {
  it('waits in the A33 queue for 1 Jan 05:00 UTC on Facebook and Instagram, with honest text and the launch picture', async () => {
    const rows = (await db.query(`SELECT platform, status, scheduled_for, content FROM social_posts WHERE created_by='launch' ORDER BY platform`)).rows;
    expect(rows.map((r) => r.platform)).toEqual(['facebook', 'instagram']);
    for (const r of rows) {
      expect(r.status).toBe('approved');
      expect(new Date(r.scheduled_for).toISOString()).toBe('2027-01-01T05:00:00.000Z');
      expect(r.content.imageUrl).toBe('https://buysense.online/launch/launch-100-1080x1350.jpg');
      expect(r.content.link).toBe(`https://buysense.online/rfq/new?utm_source=${r.platform}&utm_medium=social&utm_campaign=launch-100`);
      expect(r.content.text).toContain('first 100 requirements');
      expect(r.content.text).toContain(`utm_source=${r.platform}`);
      expect(r.content.text).not.toMatch(/guarantee|\$\d/i);
    }
    // A33's own selection (marketing.ts) and its 36-hour expiry both leave it alone until it is due.
    // Measured one minute before its time, not with now(): the real 1 Jan 2027 has passed.
    const before = '2027-01-01T04:59:00Z';
    const dueNow = (await db.query(`SELECT count(*)::int n FROM social_posts WHERE created_by='launch' AND status='approved' AND (scheduled_for IS NULL OR scheduled_for <= $1::timestamptz)`, [before])).rows[0].n;
    expect(dueNow).toBe(0);
    const expiring = (await db.query(`SELECT count(*)::int n FROM social_posts WHERE created_by='launch' AND approved_at < $1::timestamptz - interval '36 hours'`, [before])).rows[0].n;
    expect(expiring).toBe(0);
  });
});
