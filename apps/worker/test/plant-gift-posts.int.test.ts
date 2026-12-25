// Owner 24 Dec 2026 3:22 PM IST: plant gift posts on Facebook and Instagram (migration 0101), the only product posts allowed.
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

describe('plant gift posts', () => {
  it('queues 4 posts each on Facebook and Instagram at 12:30 PM IST, linking only to /our-products', async () => {
    const rows = (await db.query(`SELECT platform, status, to_char(scheduled_for AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') ist, approved_at = scheduled_for same, content
      FROM social_posts WHERE created_by='plant-gifts' ORDER BY scheduled_for, platform`)).rows;
    expect(rows.map((r) => `${r.platform} ${r.ist}`)).toEqual([
      'facebook 2026-12-25 12:30', 'instagram 2026-12-25 12:30', 'facebook 2026-12-29 12:30', 'instagram 2026-12-29 12:30',
      'facebook 2026-12-30 12:30', 'instagram 2026-12-30 12:30', 'facebook 2027-01-04 12:30', 'instagram 2027-01-04 12:30']);
    for (const r of rows) {
      expect(r.status).toBe('approved'); expect(r.same).toBe(true);
      expect(r.content.link).toBe(`https://buysense.online/our-products?utm_source=${r.platform}&utm_medium=social&utm_campaign=${r.content.campaign}`);
      expect(r.content.imageUrl).toMatch(/^https:\/\//);
      const t = String(r.content.text);
      expect(t).toContain('buysense.online/our-products');
      expect(t).toMatch(/ask us about your country/i);
      expect(t).not.toMatch(/ownmy\.shop|petite|₹|rs\.?\s?\d|\$\d|discount|% off|minimum order|days? deliver|lasts? for|christmas|new year/i);
    }
    expect(rows.filter((r) => r.content.campaign === 'c59-corporate-gifting').map((r) => r.ist)).toEqual(['2026-12-29 12:30', '2026-12-29 12:30']);
    // Inside A33's 6 a day: no day has more than 6 posts per platform.
    const busy = (await db.query(`SELECT platform, (scheduled_for AT TIME ZONE 'Asia/Kolkata')::date d, count(*)::int n FROM social_posts
      WHERE status='approved' AND scheduled_for IS NOT NULL GROUP BY 1, 2 HAVING count(*) > 6`)).rows;
    expect(busy).toEqual([]);
  });
});
